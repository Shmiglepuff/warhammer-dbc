// module/data/defaults/actors-other.mjs
// Значения по умолчанию для техники, орд, звёздных систем и кораблей.

import { makeItemCyberDefaults } from "./shared.mjs";

export const OTHER_ACTOR_DEFAULTS = {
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
    "availability": 0,
    "cyber": makeItemCyberDefaults()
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
    "binaryInteraction": "none",
    "systemFeatures": [],
    "systemZones": [],
    "inhabitants": [],
    "xenosSpecies": "",
    "gmNotes": "",
    "journalUuid": "",
    "discovered": false,
    "inProtectorate": false,
    "derived": {}
  },
  "ship": {
    "book": "",
    "source": "",
    "shipClass": "",
    "shipType": "transport",
    "shipRelation": "neutral",
    "shipModel": "auto",
    "voidShieldsDown": false,
    "voidStores": {
      "faction": "",
      "plasma": null,
      "people": 0,
      "foodQuality": "common",
      "power": "balanced",
      "powerGun": "",
      "reserveSpeed": false,
      "shieldSpent": 0,
      "halfShields": false,
      "shieldFace": "",
      "shieldMod": 0,
      "speedMod": 0,
      "reinforced": false,
      "combatId": "",
      "combatTurns": 0,
      "restartCount": 0,
      "timeRatio": 12,
      "days": 0,
      "charts": {},
      "shieldReceipts": [],
      "chant": false,
      "chanted": false,
      "overdrive": 0,
      "targetFace": "",
      "targetUuid": "",
      "sourceArc": "",
      "bsMod": 0,
      "difficultManeuver": false,
      "rangeGun": "",
      "rangeBoost": 0,
      "doubleTorpedoes": false,
      "torpedoLock": 0
    },
    "origin": "",
    "captain": "",
    "influence": 0,
    "spMax": 0,
    "passengersAboard": 0,
    "wallet": {},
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
    "apothecarion": {
      "chiefUuid": "",
      "patientUuid": "",
      "vault": [],
      "aspirants": [],
      "cohorts": [],
      "farms": [],
      "log": []
    },
    "notes": ""
  }
};
