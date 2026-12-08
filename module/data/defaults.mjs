// module/data/defaults.mjs
// Значения по умолчанию для данных system всех типов документов.
// Сгенерировано из бывшего template.json (устаревшего в Foundry v14) и
// дополнено полями, которые реально пишут листы/код и встречаются в мирах.
// Схемы моделей данных строятся из этих значений (см. module/data/models.mjs).

export const SYSTEM_DEFAULTS = {
  "Actor": {
    "vehicle": {
      "book": "",
      "source": "",
      "houserule": "",
      "faction": "",
      "subfaction": "",
      "dimensions": "",
      "lore": "",
      "vehicleClass": "",
      "vehicleType": "tank",
      "origin": "",
      "commander": "",
      "manoeuvrability": 0,
      "operate": 0,
      "size": 4,
      "chassis": {
        "type": "tracked",
        "spd": 4,
        "spdDamage": 0,
        "manoeuvreDamage": 0,
        "strength": 0,
        "unnaturalS": 0
      },
      "armour": {
        "front": 0,
        "side": 0,
        "rear": 0
      },
      "structure": {
        "value": 0,
        "max": 0,
        "critical": 0
      },
      "voidShields": {
        "count": 0,
        "max": 0,
        "activeStructure": 20
      },
      "altitude": "ground",
      "fireRounds": 0,
      "manoeuvreStatus": "",
      "dreadnought": {
        "enabled": false,
        "sanity": 50,
        "sanityMax": 50,
        "sarcophagus": 10,
        "hibernating": false
      },
      "daemonShell": {
        "enabled": false,
        "god": "",
        "allowedDaemons": "",
        "modifiers": "",
        "resourceLabel": "",
        "resourceValue": 0,
        "resourceMax": 0
      },
      "ammoReloads": 10,
      "openTopped": false,
      "traits": "",
      "factionRules": [],
      "specialRules": [],
      "options": [],
      "variants": [],
      "availableEquipment": [],
      "stations": [],
      "damageStates": [],
      "notes": "",
      "gmNotes": "",
      "availability": 0
    },
    "horde": {
      "speciesName": "",
      "faction": "",
      "descriptor": "",
      "characteristics": {
        "ws": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "bs": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "s": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "t": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "ag": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "int": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "per": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "wp": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        },
        "fel": {
          "base": 0,
          "advance": 0,
          "total": 0,
          "bonus": 0
        }
      },
      "magnitude": {
        "value": 0,
        "start": 0
      },
      "psychDamage": 0,
      "absorption": 0,
      "sizeMod": 0,
      "movement": {
        "halfMove": 0,
        "move": 0,
        "charge": 0,
        "run": 0
      },
      "enemiesInMelee": 0,
      "immuneFear": false,
      "traits": "",
      "notes": "",
      "gmNotes": ""
    },
    "starSystem": {
      "description": "",
      "sector": "",
      "region": "",
      "warpRoutes": "",
      "dominantStar": "",
      "starConfig": "",
      "systemFeatures": [],
      "inhabitants": [],
      "xenosSpecies": "",
      "gmNotes": "",
      "journalUuid": "",
      "discovered": false,
      "inProtectorate": false,
      "derived": {}
    },
    "ship": {
      "shipClass": "",
      "shipType": "transport",
      "shipRelation": "neutral",
      "shipModel": "auto",
      "voidShieldsDown": false,
      "origin": "",
      "captain": "",
      "influence": 0,
      "spMax": 0,
      "passengersAboard": 0,
      "supplies": {
        "value": 6
      },
      "defilement": 0,
      "crewIsChaos": false,
      "distortions": [],
      "hull": {
        "spaceMax": 0,
        "powerGen": 0,
        "sp": 0,
        "turnArc": "90°",
        "weaponCapacity": ""
      },
      "chars": {
        "speed": 0,
        "manoeuvrability": 0,
        "detection": 0,
        "voidShields": 0,
        "armour": 0,
        "turretRating": 0
      },
      "hullIntegrity": {
        "value": 0,
        "max": 0
      },
      "crew": {
        "population": 100,
        "morale": 100,
        "moraleMax": 100,
        "rating": ""
      },
      "officers": [],
      "notes": ""
    },
    "character": {
      "bodyType": "male",
      "race": "",
      "subrace": "",
      "ynnariPast": "",
      "harlequinPast": "",
      "harlequinMasque": "",
      "harlequinRoleMask": "",
      "navigatorHouse": "",
      "lineageOrigin": "",
      "archetype": "",
      "eliteArchetype": "",
      "eliteArchetypes": [],
      "alignment": "loyalist",
      "patronGod": "undivided",
      "isPsyker": false,
      "isTechpriest": false,
      "isRogueTrader": false,
      "imperialFaith": { "traditionKey": "", "tradition": "", "patronSaint": "" }, "virtue": "", "loyalMindset": "", "loyalOrigin": "", "godClaim": 0, "loyalAffil": "", "sainthood": 0, "saintMiracles": 0, "failureCorruption": 0, "failureCleanseHalf": 0,
      "meleeStance": "standard",
      "aiming": "none",
      "initiativeMod": 0,
      "aspirations": [],
      "experience": {
        "total": 0,
        "spent": 0,
        "spentChar": 0,
        "spentSkills": 0,
        "spentTalents": 0,
        "spentPsy": 0,
        "spentOther": 0,
        "spentElite": 0,
        "current": 0
      },
      "wounds": {
        "value": 0,
        "max": 0,
        "critical": 0,
        "firstAidUsed": false
      },
      "fate": {
        "value": 0,
        "max": 0,
        "burned": 0
      },
      "faithPoints": {
        "value": 0,
        "max": 0
      },
      "deadMight": {
        "value": 0,
        "max": 0
      },
      "fatigue": {
        "value": 0,
        "max": 0
      },
      "insanity": {
        "value": 0,
        "threshold": 0
      },
      "corruption": {
        "value": 0,
        "threshold": 0
      },
      "characteristics": {
        "ws": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "bs": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "s": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "t": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "ag": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "int": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "per": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "wp": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "fel": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        },
        "inf": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "grantedImp": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0
        }
      },
      "charDamage": {
        "ws": 0,
        "bs": 0,
        "s": 0,
        "t": 0,
        "ag": 0,
        "int": 0,
        "per": 0,
        "wp": 0,
        "fel": 0,
        "inf": 0
      },
      "skills": {
        "acrobatics": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "athletics": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "awareness": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "charm": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "command": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "commerce": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "deceive": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "dodge": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "inquiry": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "interrogate": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "intimidate": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "logic": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "medicae": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "parry": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "psyniscience": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "scrutiny": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "security": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "sleightOfHand": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "stealth": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "survival": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        },
        "techUse": {
          "rank": "untrained",
          "grantedRank": "untrained",
          "cost": 0,
          "total": -20
        }
      },
      "groupSkills": {
        "commonLore": [],
        "forbiddenLore": [],
        "scholasticLore": [],
        "linguistics": [],
        "navigation": [],
        "operate": [],
        "trade": []
      },
      "armor": {
        "head": 0,
        "leftArm": 0,
        "rightArm": 0,
        "body": 0,
        "leftLeg": 0,
        "rightLeg": 0
      },
      "movement": {
        "halfMove": 0,
        "move": 0,
        "charge": 0,
        "run": 0
      },
      "initiative": 0,
      "size": 0,
      "encumbrance": {
        "current": 0,
        "max": 0
      },
      "psyker": {
        "class": "bound",
        "rating": 0,
        "sustain": 0,
        "currentRating": 0
      },
      "cognition": {
        "value": 0,
        "max": 0,
        "regen": 0
      },
      "energy": {
        "value": 0,
        "max": 0
      },
      "geneSeed": {
        "origin": "",
        "legion": "",
        "chapter": "",
        "cultureLegion": "",
        "cultureChapter": "",
        "lost": []
      },
      "bio": {
        "gender": "",
        "age": 0,
        "height": "",
        "build": "",
        "hair": "",
        "divination": "",
        "divinationId": "",
        "divinationRoll": 0,
        "homeworld": "",
        "homeworldId": "",
        "homeworldText": "",
        "homeworldFriendlyLores": [],
        "homeworldPsyniscienceLock": false,
        "features": "",
        "prejudices": "",
        "souvenir": ""
      },
      "notes": "",
      "craftAvailable": false,
      "possessed": false,
      "haemonculus": {
        "stage": 0,
        "flesh": [],
        "warp": [],
        "splitPools": false,
        "notes": ""
      },
      "possession": {
        "demon": "katart",
        "demonName": "",
        "symbiosis": 0,
        "manifested": false,
        "greaterPossessed": false,
        "demonWounds": {
          "value": 0,
          "max": 0
        },
        "swapWs": false,
        "swapBs": false,
        "notes": ""
      },
      "reactions": "",
      "aptitudes": [],
      "advanceTalents": [],
      "paths": [],
      "world": "",
      "band": "",
      "drukhariFaction": "",
      "drukhariDistrict": "",
      "exoditeWorld": "",
      "exoditeWorldName": "",
      "insanityBonus": 0,
      "corruptionBonus": 0,
      "conditions": {
        "bleeding": false,
        "bleedingLevel": 0,
        "haemorrhaging": false,
        "haemorrhagingLevel": 0,
        "stunned": false,
        "stunnedRounds": 0,
        "fatigued": false,
        "fatiguedLevel": 0,
        "poisoned": false,
        "prone": false,
        "unconscious": false,
        "blinded": false,
        "blindedRounds": 0,
        "deafened": false,
        "burning": false,
        "burningLevel": 0,
        "radiation": false,
        "radiationLevel": 0,
        "hallucinogenic": false,
        "pinned": false,
        "crippling": false,
        "addicted": false,
        "nullField": false,
        "frenzied": false,
        "helpless": false,
        "stupor": false
      },
      "vitals": {
        "hunger": 0,
        "thirst": 0,
        "sleep": 0
      },
      "toxicity": 0,
      "infamyPoints": 0,
      "profitFactor": 0,
      "minorNpc": false
    },
    "daemon": {
      "race": "",
      "subrace": "",
      "ynnariPast": "",
      "harlequinPast": "",
      "harlequinMasque": "",
      "harlequinRoleMask": "",
      "navigatorHouse": "",
      "lineageOrigin": "",
      "archetype": "",
      "eliteArchetype": "",
      "eliteArchetypes": [],
      "alignment": "heretic",
      "isPsyker": false,
      "isTechpriest": false,
      "isRogueTrader": false,
      "imperialFaith": { "traditionKey": "", "tradition": "", "patronSaint": "" }, "virtue": "", "loyalMindset": "", "loyalOrigin": "", "godClaim": 0, "loyalAffil": "", "sainthood": 0, "saintMiracles": 0, "failureCorruption": 0, "failureCleanseHalf": 0,
      "meleeStance": "standard",
      "aiming": "none",
      "initiativeMod": 0,
      "aspirations": [],
      "experience": {
        "total": 0,
        "spent": 0,
        "spentChar": 0,
        "spentSkills": 0,
        "spentTalents": 0,
        "spentPsy": 0,
        "spentOther": 0,
        "spentElite": 0,
        "current": 0
      },
      "wounds": {
        "value": 0,
        "max": 0,
        "critical": 0,
        "firstAidUsed": false
      },
      "fate": {
        "value": 0,
        "max": 0,
        "burned": 0
      },
      "faithPoints": {
        "value": 0,
        "max": 0
      },
      "deadMight": {
        "value": 0,
        "max": 0
      },
      "fatigue": {
        "value": 0,
        "max": 0
      },
      "insanity": {
        "value": 0,
        "threshold": 0
      },
      "corruption": {
        "value": 0,
        "threshold": 0
      },
      "characteristics": {
        "ws": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "bs": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "s": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "t": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "ag": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "int": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "per": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "wp": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "fel": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "inf": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        }
      },
      "charDamage": {
        "ws": 0,
        "bs": 0,
        "s": 0,
        "t": 0,
        "ag": 0,
        "int": 0,
        "per": 0,
        "wp": 0,
        "fel": 0,
        "inf": 0
      },
      "skills": {
        "acrobatics": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "athletics": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "awareness": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "charm": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "command": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "commerce": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "deceive": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "dodge": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "inquiry": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "interrogate": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "intimidate": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "logic": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "medicae": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "parry": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "psyniscience": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "scrutiny": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "security": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "sleightOfHand": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "stealth": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "survival": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "techUse": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        }
      },
      "groupSkills": {
        "commonLore": [],
        "forbiddenLore": [],
        "scholasticLore": [],
        "linguistics": [],
        "navigation": [],
        "operate": [],
        "trade": []
      },
      "armor": {
        "head": 0,
        "leftArm": 0,
        "rightArm": 0,
        "body": 0,
        "leftLeg": 0,
        "rightLeg": 0
      },
      "movement": {
        "halfMove": 0,
        "move": 0,
        "charge": 0,
        "run": 0
      },
      "initiative": 0,
      "size": 0,
      "encumbrance": {
        "current": 0,
        "max": 0
      },
      "psyker": {
        "class": "bound",
        "rating": 0,
        "sustain": 0,
        "currentRating": 0
      },
      "cognition": {
        "value": 0,
        "max": 0,
        "regen": 0
      },
      "energy": {
        "value": 0,
        "max": 0
      },
      "geneSeed": {
        "origin": "",
        "legion": "",
        "chapter": "",
        "cultureLegion": "",
        "cultureChapter": "",
        "lost": []
      },
      "bio": {
        "gender": "",
        "age": 0,
        "height": "",
        "build": "",
        "hair": "",
        "divination": "",
        "divinationId": "",
        "divinationRoll": 0,
        "homeworld": "",
        "homeworldId": "",
        "homeworldText": "",
        "homeworldFriendlyLores": [],
        "homeworldPsyniscienceLock": false,
        "features": "",
        "prejudices": "",
        "souvenir": ""
      },
      "notes": "",
      "craftAvailable": false,
      "possessed": false,
      "possession": {
        "demon": "katart",
        "demonName": "",
        "symbiosis": 0,
        "manifested": false,
        "greaterPossessed": false,
        "demonWounds": {
          "value": 0,
          "max": 0
        },
        "swapWs": false,
        "swapBs": false,
        "notes": ""
      },
      "reactions": "",
      "aptitudes": [],
      "advanceTalents": [],
      "paths": [],
      "world": "",
      "band": "",
      "drukhariFaction": "",
      "drukhariDistrict": "",
      "exoditeWorld": "",
      "exoditeWorldName": "",
      "insanityBonus": 0,
      "corruptionBonus": 0,
      "conditions": {
        "bleeding": false,
        "bleedingLevel": 0,
        "haemorrhaging": false,
        "haemorrhagingLevel": 0,
        "stunned": false,
        "stunnedRounds": 0,
        "fatigued": false,
        "fatiguedLevel": 0,
        "poisoned": false,
        "prone": false,
        "unconscious": false,
        "blinded": false,
        "blindedRounds": 0,
        "deafened": false,
        "burning": false,
        "burningLevel": 0,
        "radiation": false,
        "radiationLevel": 0,
        "hallucinogenic": false,
        "pinned": false,
        "crippling": false,
        "addicted": false,
        "nullField": false,
        "frenzied": false,
        "helpless": false,
        "stupor": false
      },
      "allegiance": "undivided",
      "rank": "lesser",
      "form": "trueForm",
      "instabilityRating": 1,
      "trueName": "",
      "trueNameKnown": false,
      "portfolio": "",
      "activeLocus": "",
      "gifts": [],
      "isDaemon": true,
      "infamyPoints": 0,
      "patronGod": "",
      "profitFactor": 0,
      "bodyType": "male",
      "haemonculus": {
        "stage": 0,
        "flesh": [],
        "warp": [],
        "splitPools": false,
        "notes": ""
      },
      "vitals": {
        "hunger": 0,
        "thirst": 0,
        "sleep": 0
      },
      "toxicity": 0,
      "minorNpc": false
    },
    "demonPrince": {
      "race": "",
      "subrace": "",
      "ynnariPast": "",
      "harlequinPast": "",
      "harlequinMasque": "",
      "harlequinRoleMask": "",
      "navigatorHouse": "",
      "lineageOrigin": "",
      "archetype": "",
      "eliteArchetype": "",
      "eliteArchetypes": [],
      "alignment": "heretic",
      "isPsyker": false,
      "isTechpriest": false,
      "isRogueTrader": false,
      "imperialFaith": { "traditionKey": "", "tradition": "", "patronSaint": "" }, "virtue": "", "loyalMindset": "", "loyalOrigin": "", "godClaim": 0, "loyalAffil": "", "sainthood": 0, "saintMiracles": 0, "failureCorruption": 0, "failureCleanseHalf": 0,
      "meleeStance": "standard",
      "aiming": "none",
      "initiativeMod": 0,
      "aspirations": [],
      "experience": {
        "total": 0,
        "spent": 0,
        "spentChar": 0,
        "spentSkills": 0,
        "spentTalents": 0,
        "spentPsy": 0,
        "spentOther": 0,
        "spentElite": 0,
        "current": 0
      },
      "wounds": {
        "value": 0,
        "max": 0,
        "critical": 0,
        "firstAidUsed": false
      },
      "fate": {
        "value": 0,
        "max": 0,
        "burned": 0
      },
      "faithPoints": {
        "value": 0,
        "max": 0
      },
      "deadMight": {
        "value": 0,
        "max": 0
      },
      "fatigue": {
        "value": 0,
        "max": 0
      },
      "insanity": {
        "value": 0,
        "threshold": 0
      },
      "corruption": {
        "value": 0,
        "threshold": 0
      },
      "characteristics": {
        "ws": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "bs": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "s": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "t": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "ag": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "int": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "per": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "wp": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "fel": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        },
        "inf": {
          "base": 0,
          "advance": 0,
          "supernatural": 0,
          "improvement": "none",
          "total": 0,
          "bonus": 0,
          "cost": 0,
          "grantedImp": "none"
        }
      },
      "charDamage": {
        "ws": 0,
        "bs": 0,
        "s": 0,
        "t": 0,
        "ag": 0,
        "int": 0,
        "per": 0,
        "wp": 0,
        "fel": 0,
        "inf": 0
      },
      "skills": {
        "acrobatics": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "athletics": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "awareness": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "charm": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "command": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "commerce": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "deceive": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "dodge": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "inquiry": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "interrogate": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "intimidate": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "logic": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "medicae": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "parry": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "psyniscience": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "scrutiny": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "security": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "sleightOfHand": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "stealth": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "survival": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        },
        "techUse": {
          "rank": "untrained",
          "cost": 0,
          "total": -20,
          "grantedRank": "untrained"
        }
      },
      "groupSkills": {
        "commonLore": [],
        "forbiddenLore": [],
        "scholasticLore": [],
        "linguistics": [],
        "navigation": [],
        "operate": [],
        "trade": []
      },
      "armor": {
        "head": 0,
        "leftArm": 0,
        "rightArm": 0,
        "body": 0,
        "leftLeg": 0,
        "rightLeg": 0
      },
      "movement": {
        "halfMove": 0,
        "move": 0,
        "charge": 0,
        "run": 0
      },
      "initiative": 0,
      "size": 0,
      "encumbrance": {
        "current": 0,
        "max": 0
      },
      "psyker": {
        "class": "bound",
        "rating": 0,
        "sustain": 0,
        "currentRating": 0
      },
      "cognition": {
        "value": 0,
        "max": 0,
        "regen": 0
      },
      "energy": {
        "value": 0,
        "max": 0
      },
      "geneSeed": {
        "origin": "",
        "legion": "",
        "chapter": "",
        "cultureLegion": "",
        "cultureChapter": "",
        "lost": []
      },
      "bio": {
        "gender": "",
        "age": 0,
        "height": "",
        "build": "",
        "hair": "",
        "divination": "",
        "divinationId": "",
        "divinationRoll": 0,
        "homeworld": "",
        "homeworldId": "",
        "homeworldText": "",
        "homeworldFriendlyLores": [],
        "homeworldPsyniscienceLock": false,
        "features": "",
        "prejudices": "",
        "souvenir": ""
      },
      "notes": "",
      "craftAvailable": false,
      "possessed": false,
      "possession": {
        "demon": "katart",
        "demonName": "",
        "symbiosis": 0,
        "manifested": false,
        "greaterPossessed": false,
        "demonWounds": {
          "value": 0,
          "max": 0
        },
        "swapWs": false,
        "swapBs": false,
        "notes": ""
      },
      "reactions": "",
      "aptitudes": [],
      "advanceTalents": [],
      "paths": [],
      "world": "",
      "band": "",
      "drukhariFaction": "",
      "drukhariDistrict": "",
      "exoditeWorld": "",
      "exoditeWorldName": "",
      "insanityBonus": 0,
      "corruptionBonus": 0,
      "conditions": {
        "bleeding": false,
        "bleedingLevel": 0,
        "haemorrhaging": false,
        "haemorrhagingLevel": 0,
        "stunned": false,
        "stunnedRounds": 0,
        "fatigued": false,
        "fatiguedLevel": 0,
        "poisoned": false,
        "prone": false,
        "unconscious": false,
        "blinded": false,
        "blindedRounds": 0,
        "deafened": false,
        "burning": false,
        "burningLevel": 0,
        "radiation": false,
        "radiationLevel": 0,
        "hallucinogenic": false,
        "pinned": false,
        "crippling": false,
        "addicted": false,
        "nullField": false,
        "frenzied": false,
        "helpless": false,
        "stupor": false
      },
      "allegiance": "undivided",
      "rank": "prince",
      "form": "trueForm",
      "instabilityRating": 1,
      "trueName": "",
      "trueNameKnown": false,
      "portfolio": "",
      "isDaemon": true,
      "dp": {
        "favor": 0,
        "syllables": 5,
        "gifts": [],
        "banished": false,
        "trueFormDesc": "",
        "anointed": "",
        "retinueNotes": "",
        "mortalName": "",
        "ascended": false,
        "ip": 0
      },
      "infamyPoints": 0,
      "patronGod": "",
      "profitFactor": 0,
      "bodyType": "male",
      "haemonculus": {
        "stage": 0,
        "flesh": [],
        "warp": [],
        "splitPools": false,
        "notes": ""
      },
      "vitals": {
        "hunger": 0,
        "thirst": 0,
        "sleep": 0
      },
      "toxicity": 0,
      "minorNpc": false
    }
  },
  "Item": {
    "smallCraft": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "craftKind": "fighter",
      "faction": "",
      "cr": 0,
      "crAlt": 0,
      "spd": 0,
      "squadronSize": 0,
      "props": "",
      "rarity": 0,
      "qty": 1,
      "state": "stored",
      "strength": "full",
      "turnsOut": 0,
      "role": "independent"
    },
    "vehicleGear": {
      "book": "",
      "source": "",
      "houserule": "",
      "category": "general",
      "compatible": "",
      "description": "",
      "notes": "",
      "availability": 0,
      "quality": "common",
      "active": true,
      "effects": {
        "apFront": 0,
        "apSide": 0,
        "apRear": 0,
        "apAll": 0,
        "apVsDaemons": 0,
        "apVsLaserCover": 0,
        "spdMod": 0,
        "manoeuvreMod": 0,
        "swerveMod": 0,
        "sizeModHit": 0,
        "rangedHitPenalty": 0,
        "deflector": 0,
        "deflectorDaemonic": false,
        "holoField": false,
        "nightShield": false,
        "warded": false,
        "haywireImmune": false,
        "terrainMod": 0,
        "trackCritMod": 0,
        "ignoreWheelSpdDmg": false,
        "extraArmourSave": 0,
        "fireResistBonus": 0,
        "ramDamageType": "",
        "ramPen": 0,
        "ramBonusDice": 0,
        "ramNoDodgeBonus": false,
        "commandBonus": 0,
        "repairBonus": 0,
        "fearRating": 0,
        "grantTraits": []
      }
    },
    "vehicleTrait": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "benefit": "",
      "availability": 0,
      "hasRating": false,
      "rating": 0,
      "ratingLabel": "",
      "hasRating2": false,
      "rating2": 0,
      "hasRating3": false,
      "rating3": 0,
      "effects": {
        "openTopped": false,
        "manoeuvreMod": 0,
        "spdMod": 0,
        "spdDamageReduce": 0,
        "noMove": false,
        "swerveDisabled": false,
        "swerveMod": 0,
        "swerveReroll": false,
        "extraSwerveReaction": false,
        "fullMoveSpdMult": 0,
        "smallMoveOnly": false,
        "ignoreDifficultTerrain": false,
        "critHalved": false,
        "trackHitsToHull": false,
        "siege": false,
        "reloadRapid": false,
        "commandBonus": 0,
        "repairBonus": 0,
        "autonomous": false,
        "autonomousOperate": 0,
        "autonomousBS": 0,
        "autonomousAwareness": 0,
        "deflector": 0,
        "deflectorDaemonic": false,
        "deflectorShield": false,
        "flickerfield": false,
        "holoField": false,
        "nightShield": false,
        "warded": false,
        "haywireImmune": false,
        "wraithbone": false,
        "eldarWalker": false,
        "ceramite": false,
        "conductive": false,
        "damageControl": false,
        "voidShields": false,
        "volatile": false,
        "heroicPresence": false,
        "flyer": false,
        "flyerRating": 0,
        "fearRating": 0,
        "ignoreCrewCrits": false,
        "grantTraits": []
      }
    },
    "celestialBody": {
      "description": "",
      "notes": "",
      "bodyType": "planet",
      "zone": "",
      "parentId": "",
      "starClass": "",
      "starGroup": 0,
      "exotic": false,
      "bodySize": "",
      "gravity": "",
      "atmospherePresence": "",
      "atmosphereType": "",
      "climate": "",
      "habitability": "",
      "worldClass": "",
      "worldEnv": "",
      "tithe": "",
      "titheExempt": [],
      "orbitalFeatures": "",
      "territories": "",
      "government": "",
      "threat": "",
      "stationType": "",
      "presence": "",
      "allegiance": "",
      "xenosSpecies": "",
      "xenosCustom": "",
      "gmNotes": "",
      "signal": false,
      "scouted": false,
      "revealed": false,
      "dynasty": "",
      "extractiums": [],
      "defense": {
        "weapons": "",
        "garrison": "",
        "patrols": "",
        "strength": "",
        "notes": ""
      },
      "population": {
        "species": "",
        "size": "",
        "notes": ""
      },
      "improvements": [],
      "resources": {
        "ore": 0,
        "promethium": 0,
        "adamantium": 0,
        "phlogiston": 0,
        "organics": 0,
        "plasteel": 0,
        "weapons": 0,
        "tech": 0,
        "provisions": 0,
        "manpower": 0,
        "archeotech": 0,
        "xenotech": 0,
        "heretek": 0,
        "notes": ""
      }
    },
    "disease": {
      "book": "",
      "source": "",
      "houserule": "",
      "fanmade": false,
      "poxFamily": false,
      "strain": "",
      "diseaseType": "warp",
      "severity": "",
      "god": "nurgle",
      "contagion": "",
      "incubation": "",
      "symptoms": "",
      "vectors": "",
      "cure": "",
      "active": false,
      "description": "",
      "notes": ""
    },
    "cargo": {
      "book": "",
      "source": "",
      "cargoType": "minerals",
      "lc": 1,
      "quantity": 1,
      "quality": "common",
      "rarity": 0,
      "baseRarity": "",
      "shipSupply": false,
      "rarityManual": false,
      "xenos": false,
      "astartes": false,
      "inHold": false,
      "price": 0,
      "origin": "",
      "consignee": "",
      "description": "",
      "notes": ""
    },
    "torpedo": {
      "warhead": "plasma",
      "navSystem": "standard",
      "quantity": 0,
      "description": "",
      "notes": ""
    },
    "component": {
      "book": "",
      "source": "",
      "kind": "supplemental",
      "power": 0,
      "space": 0,
      "sp": 0,
      "rarity": 0,
      "quality": "common",
      "qualityPicks": [],
      "qualityCustom": false,
      "hulls": "",
      "aspects": "",
      "description": "",
      "notes": "",
      "essential": false,
      "external": false,
      "damaged": false,
      "status": "intact",
      "lcBonus": 0,
      "pcBonus": 0,
      "modChar": "",
      "modValue": 0,
      "shipProps": [],
      "hull": {
        "spaceMax": 0,
        "powerGen": 0,
        "turnArc": "90°",
        "weaponCapacity": "",
        "hullIntegrity": 0
      },
      "chars": {
        "speed": 0,
        "manoeuvrability": 0,
        "detection": 0,
        "voidShields": 0,
        "armour": 0,
        "turretRating": 0
      },
      "weapon": {
        "wType": "macrobattery",
        "strength": 0,
        "damage": "",
        "crit": 0,
        "range": 0,
        "arc": ""
      }
    },
    "weapon": {
      "book": "",
      "source": "",
      "slug": "",
      "description": "",
      "notes": "",
      "rangeBands": [],
      "offProfile": {},
      "gripProps2h": [],
      "corEffects": [],
      "weaponClass": "melee",
      "weaponType": "laser",
      "range": 0,
      "reach": "",
      "balance": 0,
      "grips": "",
      "profileLabel": "",
      "profiles": [],
      "reload": "1",
      "magazineCur": 0,
      "magazineMax": 0,
      "rof_single": 0,
      "rof_semi": 0,
      "rof_full": 0,
      "damage": "",
      "damageType": "impact",
      "penetration": 0,
      "quality": "common",
      "availability": 0,
      "weight": 0,
      "attackBonus": 0,
      "special": "",
      "equipped": false,
      "loadedAmmoId": "",
      "weaponProps": [],
      "needsRecharge": false,
      "legacyWeapon": false,
      "sacred": false,
      "daemonWeapon": {
        "bound": false,
        "god": "",
        "demonName": "",
        "binding": 0,
        "demonWb": 0,
        "demonInf": 0,
        "subdued": false,
        "runic": false,
        "properties": [],
        "preProps": [],
        "preDamage": "",
        "prePen": 0
      },
      "vehicleMount": {
        "isMounted": false,
        "operator": "gunner",
        "stationId": "",
        "mount": "turret",
        "hArc": "360°",
        "vArc": "",
        "standard": false,
        "reloads": 10,
        "options": [],
        "slotId": ""
      },
      "drukhari": false,
      "houserule": "",
      "shieldAP": 0,
      "shieldForm": "",
      "shieldZones": "",
      "category": "",
      "effects": {
        "attackMod": 0,
        "balanceMod": 0,
        "clipMod": 0,
        "clipMult": 0,
        "damageMod": 0,
        "penMod": 0,
        "rangeMod": 0,
        "rangeMult": 0,
        "reliabilityMod": 0,
        "rofFullMod": 0,
        "rofSemiMod": 0
      },
      "installedOn": "",
      "modGroup": "",
      "requirement": "",
      "damageSubtype": ""
    },
    "weaponMod": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "category": "ranged",
      "modGroup": "other",
      "requirement": "",
      "installedOn": "",
      "weight": 0,
      "availability": 0,
      "quality": "common",
      "effects": {
        "attackMod": 0,
        "damageMod": 0,
        "penMod": 0,
        "rangeMod": 0,
        "rangeMult": 1,
        "clipMod": 0,
        "clipMult": 1,
        "rofSemiMod": 0,
        "rofFullMod": 0,
        "reliabilityMod": 0,
        "balanceMod": 0,
        "weightPct": 0,
        "addProps": [],
        "removeProps": []
      },
      "drukhari": false,
      "attackBonus": 0,
      "daemonWeapon": {
        "subdued": false
      },
      "damage": "",
      "damageType": "",
      "grips": "",
      "legacyWeapon": false,
      "magazineCur": 0,
      "magazineMax": 0,
      "penetration": 0,
      "profileLabel": "",
      "range": 0,
      "reload": "",
      "rof_full": 0,
      "rof_semi": 0,
      "rof_single": 0,
      "sacred": false,
      "special": "",
      "weaponClass": "",
      "weaponType": "",
      "damageSubtype": ""
    },
    "ammo": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "weaponTypes": [],
      "ammoCategory": "bullets",
      "rarity": 0,
      "quantity": 0,
      "weight": 0,
      "availability": 0,
      "attackMod": 0,
      "damageMod": 0,
      "damageDiceMod": 0,
      "damageTypeOverride": "",
      "penetrationMod": 0,
      "rangeMod": 0,
      "rangeMultiplier": 1.0,
      "special": "",
      "properties": [],
      "condMods": [],
      "drukhari": false
    },
    "armor": {
      "book": "",
      "source": "",
      "slug": "",
      "description": "",
      "notes": "",
      "armorType": "simple",
      "stacks": false,
      "maxAgility": 100,
      "propRatings": {},
      "apSecond": {
        "kind": "",
        "head": 0,
        "body": 0,
        "arms": 0,
        "legs": 0
      },
      "auramite": false,
      "agPenalty": 0,
      "unS": 0,
      "sizeMin": 0,
      "ablative": {
        "value": 0,
        "max": 0
      },
      "equipped": false,
      "head": 0,
      "body": 0,
      "leftArm": 0,
      "rightArm": 0,
      "leftLeg": 0,
      "rightLeg": 0,
      "quality": "common",
      "availability": 0,
      "weight": 0,
      "properties": [],
      "strengthBonus": 0,
      "wpBonus": 0,
      "drukhari": false,
      "fieldMode": "",
      "special": "",
      "activatable": false,
      "active": false,
      "category": "",
      "effects": {
        "apAll": 0,
        "apArms": 0,
        "apBody": 0,
        "apHead": 0,
        "apLegs": 0,
        "apVsBlast": 0,
        "apVsEnergy": 0,
        "apVsImpact": 0,
        "apVsRending": 0,
        "maxAgilityMod": 0
      },
      "installedOn": "",
      "modGroup": "",
      "requirement": "",
      "visorAP": 0,
      "helmetOff": false,
      "armourHistories": [],
      "pristineSoiled": false,
      "reconstructedMods": [],
      "chosenGod": "",
      "heroTrance": false,
      "unknownRoll": 0,
      "retreatCount": 0
    },
    "armorMod": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "category": "armor",
      "modGroup": "general",
      "requirement": "",
      "installedOn": "",
      "weight": 0,
      "availability": 0,
      "quality": "common",
      "activatable": false,
      "active": false,
      "effects": {
        "apAll": 0,
        "apHead": 0,
        "apBody": 0,
        "apArms": 0,
        "apLegs": 0,
        "apVsEnergy": 0,
        "apVsImpact": 0,
        "apVsRending": 0,
        "apVsBlast": 0,
        "maxAgilityMod": 0,
        "addProps": [],
        "charBonusStat": "",
        "charBonusValue": 0,
        "charBonuses": [],
        "charValueBonuses": [],
        "armourAll": 0,
        "naturalArmour": 0,
        "fearRating": 0,
        "sizeMod": 0,
        "initMod": 0,
        "speedMod": 0,
        "woundsBonus": 0
      },
      "drukhari": false,
      "weaponProps": [],
      "body": 0,
      "head": 0,
      "leftArm": 0,
      "leftLeg": 0,
      "maxAgility": 0,
      "rightArm": 0,
      "rightLeg": 0,
      "stacks": false,
      "strengthBonus": 0,
      "wpBonus": 0
    },
    "forcefield": {
      "book": "",
      "source": "",
      "slug": "",
      "description": "",
      "notes": "",
      "shieldNature": "technological",
      "shieldType": "dome",
      "ratingMin": 1,
      "ratingMax": 35,
      "overloadThreshold": 10,
      "currentRating": 0,
      "isSpecialRating": false,
      "equipped": false,
      "status": "inactive",
      "quality": "common",
      "availability": 2,
      "weight": 0,
      "drukhari": false
    },
    "gear": {
      "book": "",
      "source": "",
      "slug": "",
      "description": "",
      "notes": "",
      "quantity": 1,
      "weight": 0,
      "availability": 0,
      "quality": "common",
      "gearCategory": "misc",
      "linkedWeapon": "",
      "worn": "",
      "effect": "",
      "reminder": "",
      "qualityEffects": {
        "poor": "",
        "good": "",
        "best": ""
      },
      "isRig": false,
      "rig": {
        "comfort": "normal",
        "backSlot": false,
        "slots": [],
        "magLocks": []
      },
      "itemSize": "",
      "bonuses": [],
      "drukhari": false,
      "eldar": false,
      "folderPath": [],
      "installed": "",
      "toolCategory": ""
    },
    "drug": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "drugCategory": "medicine",
      "deliveryMethod": "injection",
      "quantity": 1,
      "weight": 0,
      "availability": 0,
      "quality": "common",
      "duration": "",
      "effect": "",
      "afterEffect": "",
      "afterEffectDice": "",
      "afterEffectCharDamage": {
        "stat": "",
        "formula": ""
      },
      "hasAfterEffect": false,
      "addiction": {
        "hasAddiction": false,
        "isAddicted": false,
        "minDose": 0,
        "testChar": "t",
        "testMod": 0,
        "frequency": "",
        "penalty": ""
      },
      "statMods": {
        "ws": 0,
        "bs": 0,
        "s": 0,
        "t": 0,
        "ag": 0,
        "int": 0,
        "per": 0,
        "wp": 0,
        "fel": 0
      },
      "afterEffectStatMods": {
        "ws": 0,
        "bs": 0,
        "s": 0,
        "t": 0,
        "ag": 0,
        "int": 0,
        "per": 0,
        "wp": 0,
        "fel": 0
      },
      "specialEffects": {
        "removesBleedingLevels": 0,
        "removesHaemorrhagingLevels": 0,
        "removesFatigueLevels": 0,
        "removesWounds": 0,
        "healFormula": "",
        "healsWoundsPerRound": "",
        "woundDamage": "",
        "grantsFatigue": 0,
        "woundsToToughness": false,
        "removesCondition": "",
        "removesConditionLevel": 0,
        "grantsCondition": "",
        "grantsConditionLevel": 1,
        "immuneToPoisons": false,
        "counteractsDrugs": false,
        "removesRadiation": false,
        "bonusVsPoisons": 0,
        "reduceDamageOnHit": 0,
        "noSleepNeeded": false,
        "noFatigueFromMarch": false,
        "customEffect": ""
      },
      "afterEffectSpecial": {
        "removesBleedingLevels": 0,
        "removesHaemorrhagingLevels": 0,
        "removesFatigueLevels": 0,
        "removesWounds": 0,
        "healFormula": "",
        "woundDamage": "",
        "grantsFatigue": 0,
        "grantsCondition": "",
        "grantsConditionLevel": 1,
        "customEffect": ""
      },
      "poisonVector": [],
      "poisonEffect": "",
      "poisonTestChar": "t",
      "poisonTestMod": 0,
      "activeEffect": {
        "isActive": false,
        "isAfterEffect": false,
        "appliedAt": null,
        "expiresAt": null,
        "roundsRemaining": 0,
        "charDamageStat": "",
        "charDamageAmount": 0
      }
    },
    "tool": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "quantity": 1,
      "weight": 0,
      "availability": 0,
      "quality": "common",
      "toolCategory": "general",
      "linkedWeapon": "",
      "effect": "",
      "reminder": "",
      "qualityEffects": {
        "poor": "",
        "good": "",
        "best": ""
      },
      "bonuses": [],
      "drukhari": false,
      "gearCategory": "",
      "installed": "",
      "isRig": false,
      "itemSize": "",
      "rig": {
        "backSlot": false,
        "comfort": ""
      },
      "worn": ""
    },
    "cybernetic": {
      "description": "",
      "notes": "",
      "installed": "",
      "linkedWeapon": "",
      "quality": "common",
      "availability": 0,
      "weight": 0,
      "effect": "",
      "gearCategory": "",
      "isRig": false,
      "itemSize": "",
      "qualityEffects": {
        "best": "",
        "good": "",
        "poor": ""
      },
      "quantity": 0,
      "rig": {
        "backSlot": false,
        "comfort": ""
      },
      "toolCategory": "",
      "worn": ""
    },
    "talent": {
      "book": "",
      "source": "",
      "slug": "",
      "description": "",
      "notes": "",
      "benefit": "",
      "tier": 1,
      "requirement": "",
      "aptitudes": [],
      "aptSource": "",
      "aspirations": [],
      "god": "",
      "specialization": "",
      "cost": 0,
      "purchased": false,
      "granted": false,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "charBonuses": [],
        "charValueBonuses": [],
        "armourAll": 0,
        "naturalArmour": 0,
        "apAll": 0,
        "apHead": 0,
        "apBody": 0,
        "apArms": 0,
        "apLegs": 0,
        "initMod": 0,
        "fearRating": 0,
        "sizeMod": 0,
        "speedMod": 0,
        "woundsBonus": 0
      },
      "weaponProps": [],
      "testChar": "",
      "testMod": 0
    },
    "ability": {
      "description": "",
      "notes": "",
      "benefit": "",
      "cost": 0,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "fearRating": 0,
        "initMod": 0
      },
      "god": "",
      "requirement": "",
      "specialization": "",
      "testChar": "",
      "testMod": 0,
      "tier": 0
    },
    "mutation": {
      "description": "",
      "notes": "",
      "benefit": "",
      "book": "",
      "source": "",
      "roll": "",
      "god": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "charBonuses": [],
        "charValueBonuses": [],
        "armourAll": 0,
        "fearRating": 0,
        "sizeMod": 0,
        "initMod": 0,
        "speedMod": 0
      },
      "requirement": "",
      "cost": 0,
      "specialization": "",
      "testChar": "",
      "testMod": 0,
      "tier": 0
    },
    "mentalDisorder": {
      "description": "",
      "notes": "",
      "testChar": "wp",
      "testMod": 0,
      "benefit": "",
      "cost": 0,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "fearRating": 0,
        "initMod": 0
      },
      "god": "",
      "requirement": "",
      "specialization": "",
      "tier": 0
    },
    "navigatorPower": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "xpCost": 0,
      "requirement": "",
      "action": "half",
      "sustainable": false,
      "isSustained": false,
      "testChar": "wp",
      "testMod": 0,
      "opposed": false,
      "range": "",
      "powerKind": "Концентрация, Ментальное",
      "damage": "",
      "damageType": "energy",
      "penetration": 0,
      "effect": ""
    },
    "trait": {
      "slug": "",
      "description": "",
      "notes": "",
      "benefit": "",
      "book": "",
      "source": "",
      "hasRating": false,
      "rating": 0,
      "hasRating2": false,
      "rating2": 0,
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "charBonuses": [],
        "charValueBonuses": [],
        "armourAll": 0,
        "naturalArmour": 0,
        "apAll": 0,
        "apHead": 0,
        "apBody": 0,
        "apArms": 0,
        "apLegs": 0,
        "fearRating": 0,
        "sizeMod": 0,
        "initMod": 0,
        "speedMod": 0,
        "woundsBonus": 0
      },
      "weaponProps": [],
      "requirement": ""
    },
    "implant": {
      "book": "",
      "source": "",
      "slug": "",
      "description": "",
      "notes": "",
      "category": "mechanicus",
      "quality": "common",
      "availability": 0,
      "weight": 0,
      "effect": "",
      "installed": "",
      "linkedWeapon": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "charBonuses": [],
        "charValueBonuses": [],
        "armourAll": 0,
        "naturalArmour": 0,
        "apAll": 0,
        "apHead": 0,
        "apBody": 0,
        "apArms": 0,
        "apLegs": 0,
        "fearRating": 0,
        "sizeMod": 0,
        "initMod": 0,
        "speedMod": 0,
        "woundsBonus": 0
      },
      "shield": {
        "enabled": false,
        "shieldNature": "technological",
        "shieldType": "deflector",
        "ratingMin": 1,
        "ratingMax": 10,
        "overloadThreshold": 0,
        "isSpecialRating": false,
        "currentRating": 0,
        "equipped": false,
        "status": "inactive"
      },
      "weaponProps": []
    },
    "psychicPower": {
      "description": "",
      "notes": "",
      "book": "",
      "source": "",
      "requirement": "",
      "duration": "",
      "targetMode": "auto",
      "maxTargets": "",
      "cost": 0,
      "discipline": "",
      "subtype": "",
      "powerType": "attack",
      "extraTypes": [],
      "shootSubtype": "",
      "cycle": 0,
      "cycleFree": false,
      "prRequired": 1,
      "testChar": "wp",
      "testMod": 0,
      "action": "half",
      "range": "",
      "sustainable": false,
      "sustainCost": 1,
      "sustainAction": "free",
      "damage": "",
      "damageType": "energy",
      "damageSubtype": "",
      "penetration": 0,
      "penFormula": "",
      "opposed": {
        "char": "",
        "mod": 0,
        "safe": false
      },
      "weaponProps": [],
      "charDamageStat": "",
      "charDamageFormula": "",
      "profiles": [],
      "variants": [],
      "effect": "",
      "isSustained": false,
      "manifestedEPR": 0,
      "manifestedBPR": 0,
      "manifestedDoS": 0,
      "effects": {
        "targetScope": "self",
        "charBonusStat": "",
        "charBonusValue": 0,
        "charBonuses": [],
        "charValueBonuses": [],
        "armourAll": 0,
        "armourFormula": "",
        "initMod": 0,
        "initFormula": "",
        "speedMod": 0,
        "speedFormula": "",
        "flyerFormula": "",
        "woundsBonus": 0,
        "woundsFormula": "",
        "fearRating": 0,
        "fearFormula": "",
        "fearAura": false,
        "sizeMod": 0,
        "extraReactions": 0,
        "ablativeFormula": "",
        "forceFieldFormula": "",
        "healFormula": "",
        "clearFatigue": "",
        "clearConditions": [],
        "inflictConditions": [],
        "testMods": [],
        "veilDelta": 0,
        "phenomenaMod": 0,
        "corGain": "",
        "corTarget": "",
        "insanityTarget": "",
        "fatigueSelf": "",
        "fatigueTarget": "",
        "rerollRule": "",
        "specialTags": [],
        "grantedTraits": "",
        "autoGenerated": false,
        "weaponBuff": {
          "enabled": false,
          "scope": "equipped",
          "damageMod": 0,
          "damageFormula": "",
          "penMod": 0,
          "penFormula": "",
          "rangeMod": 0,
          "damageType": "",
          "damageSubtype": "",
          "addProps": []
        }
      }
    },
    "techPower": {
      "book": "",
      "source": "",
      "description": "",
      "notes": "",
      "discipline": "",
      "subtype": "",
      "miracleType": "imperative",
      "extraTypes": [],
      "iron": "",
      "cost": 0,
      "rating": 1,
      "cognitionCost": 1,
      "energyCost": 0,
      "sustainCost": 0,
      "sustainAction": "free",
      "testSkill": "techUse",
      "testMod": 0,
      "action": "full",
      "sustained": false,
      "compiled": false,
      "range": "",
      "damage": "",
      "damageType": "energy",
      "penetration": 0,
      "effect": "",
      "effects": {
        "charBonusStat": "",
        "charBonusValue": 0,
        "charBonuses": [],
        "charValueBonuses": [],
        "armourAll": 0,
        "naturalArmour": 0,
        "apAll": 0,
        "apHead": 0,
        "apBody": 0,
        "apArms": 0,
        "apLegs": 0,
        "fearRating": 0,
        "sizeMod": 0,
        "initMod": 0,
        "speedMod": 0,
        "woundsBonus": 0
      }
    }
  }
};
