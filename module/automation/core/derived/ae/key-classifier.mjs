// module/automation/core/derived/ae/key-classifier.mjs
// Классификация ключей ActiveEffect и распределение изменений по доменным корзинам.

import { SKILLS_DEF } from "../../../../constants/skills.mjs";
import { CHAR_KEYS, HIT_LOCATIONS } from "../snapshot-schema.mjs";

const CHAR_KEY_SET = new Set(CHAR_KEYS);
const HIT_LOC_SET = new Set(HIT_LOCATIONS);

export function classifyChangeKey(key) {
  let m = key.match(/^system\.characteristics\.([a-z]+)\.total$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charTotal", stat: m[1] };

  m = key.match(/^wda\.char\.([a-z]+)(?:\.mod)?$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charTotal", stat: m[1] };

  m = key.match(/^system\.characteristics\.([a-z]+)\.bonus$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charBonus", stat: m[1] };

  m = key.match(/^wda\.unnatural\.([a-z]+)$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charUnnatural", stat: m[1] };

  m = key.match(/^wda\.char\.([a-z]+)\.unnatural$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charUnnatural", stat: m[1] };

  m = key.match(/^wda\.skill\.([a-zA-Z]+)$/);
  if (m && Object.hasOwn(SKILLS_DEF, m[1])) return { kind: "skill", skill: m[1] };

  if (key === "system.absorption.all") return { kind: "absorptionAll" };
  if (key === "wda.armor.all" || key === "wda.armour.all") return { kind: "armorAll" };

  m = key.match(/^system\.absorption\.([a-zA-Z]+)$/);
  if (m && HIT_LOC_SET.has(m[1])) return { kind: "absorptionLoc", loc: m[1] };

  m = key.match(/^wda\.armou?r\.([a-zA-Z]+)$/);
  if (m && HIT_LOC_SET.has(m[1])) return { kind: "armorLoc", loc: m[1] };

  if (key === "system.initiative" || key === "wda.init") return { kind: "initiative" };
  if (key === "system.movement.spd" || key === "wda.spd" || key === "wda.speed") return { kind: "speed" };
  if (key === "wda.flyer") return { kind: "flyer" };
  if (key === "wda.woundsMax") return { kind: "woundsMax" };
  if (key === "wda.fear") return { kind: "fear" };
  if (key === "wda.size") return { kind: "size" };
  if (key === "wda.reactions") return { kind: "reactions" };
  if (key === "wda.pr") return { kind: "pr" };
  if (key === "wda.forceField") return { kind: "forceField" };
  if (key === "system.wounds.ablative" || key === "wda.ablative") return { kind: "ablative" };

  return null;
}

export function partitionChanges(changes) {
  const buckets = {
    charTotalChanges: new Map(),
    charUnnaturalChanges: new Map(),
    charBonusChanges: new Map(),
    skillChanges: [],
    armorChanges: [],
    initChanges: [],
    speedChanges: [],
    flyerChanges: [],
    woundsMaxChanges: [],
    fearChanges: [],
    sizeChanges: [],
    reactionChanges: [],
    prChanges: [],
    forceFieldChanges: [],
    ablativeChanges: [],
    appliedCount: 0
  };

  for (const ch of changes) {
    const parsed = classifyChangeKey(ch.key);
    if (!parsed) continue;
    buckets.appliedCount++;
    switch (parsed.kind) {
      case "skill":
        buckets.skillChanges.push({ ...ch, skill: parsed.skill });
        break;
      case "charTotal": {
        let arr = buckets.charTotalChanges.get(parsed.stat);
        if (!arr) { arr = []; buckets.charTotalChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "charUnnatural": {
        let arr = buckets.charUnnaturalChanges.get(parsed.stat);
        if (!arr) { arr = []; buckets.charUnnaturalChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "charBonus": {
        let arr = buckets.charBonusChanges.get(parsed.stat);
        if (!arr) { arr = []; buckets.charBonusChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "absorptionAll":
      case "armorAll":
      case "absorptionLoc":
      case "armorLoc":
        buckets.armorChanges.push({ ...ch, parsed });
        break;
      case "initiative":
        buckets.initChanges.push(ch);
        break;
      case "speed":
        buckets.speedChanges.push(ch);
        break;
      case "flyer":
        buckets.flyerChanges.push(ch);
        break;
      case "woundsMax":
        buckets.woundsMaxChanges.push(ch);
        break;
      case "fear":
        buckets.fearChanges.push(ch);
        break;
      case "size":
        buckets.sizeChanges.push(ch);
        break;
      case "reactions":
        buckets.reactionChanges.push(ch);
        break;
      case "pr":
        buckets.prChanges.push(ch);
        break;
      case "forceField":
        buckets.forceFieldChanges.push(ch);
        break;
      case "ablative":
        buckets.ablativeChanges.push(ch);
        break;
    }
  }

  return buckets;
}
