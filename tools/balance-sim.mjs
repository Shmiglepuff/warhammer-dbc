#!/usr/bin/env node
// tools/balance-sim.mjs
// Permanent DoomBC / Liber Aeternum / Книга Трона Monte Carlo combat & XP-curve simulator.
// Imports live Necron weapon profiles directly from `module/constants/necrons/arsenal.mjs`.
// Zero external dependencies (Node 24+ ESM).
//
// Commands:
//   node tools/balance-sim.mjs list
//   node tools/balance-sim.mjs duel --a necron-envoy --b rt-aristocrat [--trials 5000] [--cover 4] [--ep 2] [--hit-bonus 10]
//   node tools/balance-sim.mjs bench --build necron-envoy [--cover 4] [--ep 2] [--trials 5000]
//   node tools/balance-sim.mjs squad --party rt-aristocrat,rt-tempestus,necron-envoy --boss terminator-lord [--trials 3000]
//   node tools/balance-sim.mjs xp-curve --a necron-envoy --b rt-aristocrat

import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT = path.resolve(__dirname, "..");

const { NECRON_WEAPONS } = await import(pathToFileURL(path.join(ROOT, "module/constants/necrons/arsenal.mjs")).href);

// ── Dice & Weapon Parsing ────────────────────────────────────────────────────
function randInt(n) { return 1 + Math.floor(Math.random() * n); }

function parseFormula(str) {
  const m = String(str || "1d10").match(/(\d+)\s*d\s*(\d+)(?:\s*([+-])\s*(\d+))?/i);
  if (!m) return { count: 1, sides: 10, flat: 0 };
  return {
    count: Number(m[1]),
    sides: Number(m[2]),
    flat: m[4] ? (m[3] === "-" ? -Number(m[4]) : Number(m[4])) : 0
  };
}

function parseNecronWeapon(name) {
  const w = NECRON_WEAPONS.find(x => x.name.toLowerCase() === String(name).toLowerCase());
  if (!w) throw new Error(`Necron weapon not found in arsenal.mjs: "${name}"`);
  const f = parseFormula(w.damage);
  const propsStr = String(w.properties || "");
  const getRating = (rx) => { const m = propsStr.match(rx); return m ? Number(m[1]) : 0; };
  const rofParts = String(w.rof || "S/—/—").split("/").map(p => /^[sс]$/i.test(p.trim()) ? 1 : (Number(p.replace(/[^0-9]/g, "")) || 0));
  const isMelee = w.category === "melee";
  return {
    name: w.name,
    isMelee,
    dice: f.count,
    sides: f.sides,
    flat: f.flat,
    pen: Number(w.pen || 0),
    rof: isMelee ? 1 : Math.max(rofParts[2] || 0, rofParts[1] || 0, rofParts[0] || 1),
    fireMode: isMelee ? "melee" : (rofParts[2] > 0 ? "full" : (rofParts[1] > 0 ? "semi" : "single")),
    tearing: /\bTearing\b/i.test(propsStr),
    proven: getRating(/\bProven\s*\((\d+)\)/i),
    gauss: getRating(/\bGauss\s*\((\d+)\)/i),
    felling: getRating(/\bFelling\s*\((\d+)\)/i),
    melta: /\bMelta\b/i.test(propsStr),
    corrosive: getRating(/\bCorrosive\s*\((\d+)\)/i),
    hyperphase: /\bHyperphase\b/i.test(propsStr),
    voidSever: /\bVoid-Sever\b/i.test(propsStr),
    storm: getRating(/\bStorm\s*\((\d+)\)/i) || (/\bStorm\b/i.test(propsStr) ? 2 : 0),
    extreme: getRating(/\bExtreme\s*\((\d+)\)/i) || 10
  };
}

// ── Canonical Presets (DoomBC Corebook + Книга Трона + Liber Aeternum) ───────
export const PRESETS = {
  "necron-envoy": {
    label: "Некрон · Придворный Эмиссар (3 000 XP, без элитки, без Гробницы)",
    race: "necron", xpRate: 1.0,
    ws: 42, bs: 46, s: 35, unnS: 3, t: 45, unnT: 4, ag: 42,
    wounds: 17, ap: 6, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 52, parry: 42, reactions: 1,
    livingMetal: { dice: 1, sides: 5, flat: 0 },
    reanimation: true, hasTomb: false, trueGrit: false,
    weapon: parseNecronWeapon("Излучатель Частиц"),
    meleeWeapon: parseNecronWeapon("Гиперфазовый Кинжал")
  },
  "necron-envoy-gauss": {
    label: "Некрон · Придворный Эмиссар с Гаусс-расщепителем (3 000 XP)",
    race: "necron", xpRate: 1.0,
    ws: 42, bs: 48, s: 35, unnS: 3, t: 45, unnT: 4, ag: 42,
    wounds: 17, ap: 6, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 52, parry: 42, reactions: 1,
    livingMetal: { dice: 1, sides: 5, flat: 0 },
    reanimation: true, hasTomb: false, trueGrit: false,
    weapon: parseNecronWeapon("Гаусс-расщепитель")
  },
  "necron-envoy-nihilakh": {
    label: "Некрон · Эмиссар Нигилах в укрытии (3 000 XP: AP 8, СБ 3, +10 абл.)",
    race: "necron", xpRate: 1.0,
    ws: 42, bs: 46, s: 35, unnS: 3, t: 48, unnT: 4, ag: 38,
    wounds: 27, ap: 8, superArmour: 3, field: 0, fieldOverload: 0,
    dodge: 48, parry: 42, reactions: 1,
    livingMetal: { dice: 1, sides: 5, flat: 0 },
    reanimation: true, hasTomb: false, trueGrit: false,
    weapon: parseNecronWeapon("Гаусс-Пистолет")
  },
  "necron-immortal": {
    label: "Некрон · Ветеран Бессмертных (3 000 XP, Усил. Корпус M7)",
    race: "necron", xpRate: 1.0,
    ws: 42, bs: 52, s: 40, unnS: 3, t: 50, unnT: 4, ag: 32,
    wounds: 20, ap: 7, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 38, parry: 42, reactions: 1,
    livingMetal: { dice: 1, sides: 5, flat: 0 },
    reanimation: true, hasTomb: true, trueGrit: true,
    weapon: parseNecronWeapon("Гаусс-бластер")
  },
  "rt-aristocrat": {
    label: "Человек ВТ · Аристократ (3 750 XP, Heavy Mesh, Archeotech Laser + Power Sword)",
    race: "human", xpRate: 1.25,
    ws: 44, bs: 44, s: 35, unnS: 0, t: 38, unnT: 0, ag: 46,
    wounds: 14, ap: 6, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 56, parry: 54, reactions: 1,
    livingMetal: null, reanimation: false, hasTomb: false, trueGrit: false,
    weapon: { name: "Archeotech Laser", isMelee: false, dice: 1, sides: 10, flat: 9, pen: 4, rof: 2, fireMode: "semi", tearing: false, proven: 0, gauss: 0, felling: 0, melta: false, corrosive: 0, hyperphase: false, voidSever: false, storm: 0, extreme: 9 }
  },
  "rt-rogue-trader-6k": {
    label: "Человек ВТ · Элитка Вольный Торговец (7 500 XP, Light PA + Conversion 1-50 + Plasma Pistol)",
    race: "human", xpRate: 1.25,
    ws: 50, bs: 52, s: 45, unnS: 0, t: 44, unnT: 0, ag: 48,
    wounds: 18, ap: 8, superArmour: 0, field: 50, fieldOverload: 10,
    dodge: 58, parry: 55, reactions: 2,
    livingMetal: null, reanimation: false, hasTomb: false, trueGrit: false,
    weapon: { name: "Plasma Pistol (Good.Q)", isMelee: false, dice: 1, sides: 10, flat: 9, pen: 8, rof: 2, fireMode: "semi", tearing: false, proven: 0, gauss: 0, felling: 0, melta: false, corrosive: 0, hyperphase: false, voidSever: false, storm: 0, extreme: 10 }
  },
  "rt-tempestus": {
    label: "Человек ВТ · Штурмовик Темпестус (3 750 XP, Carapace 7, Hotshot Lasgun)",
    race: "human", xpRate: 1.25,
    ws: 40, bs: 52, s: 38, unnS: 0, t: 40, unnT: 0, ag: 48,
    wounds: 13, ap: 7, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 58, parry: 40, reactions: 1,
    livingMetal: null, reanimation: false, hasTomb: false, trueGrit: false,
    weapon: { name: "Hotshot Lasgun (Good.Q)", isMelee: false, dice: 1, sides: 10, flat: 5, pen: 7, rof: 3, fireMode: "semi", tearing: false, proven: 0, gauss: 0, felling: 0, melta: false, corrosive: 0, hyperphase: false, voidSever: false, storm: 0, extreme: 10 }
  },
  "csm-tactical": {
    label: "ХСМ · Тактический Десантник (3 000 XP, Power Armour 9, L. Bolter)",
    race: "astartes", xpRate: 1.0,
    ws: 48, bs: 48, s: 45, unnS: 4, t: 45, unnT: 4, ag: 42,
    wounds: 19, ap: 9, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 42, parry: 48, reactions: 1, nimble: 10,
    livingMetal: null, reanimation: false, hasTomb: false, trueGrit: false,
    weapon: { name: "L. Bolter", isMelee: false, dice: 1, sides: 10, flat: 9, pen: 4, rof: 3, fireMode: "semi", tearing: true, proven: 0, gauss: 0, felling: 0, melta: false, corrosive: 0, hyperphase: false, voidSever: false, storm: 0, extreme: 10 }
  },
  "cultist": {
    label: "Манекен · Культист / Пират (AP 3, T 30, 10 Ран)",
    race: "human", xpRate: 1.25,
    ws: 32, bs: 32, s: 30, unnS: 0, t: 30, unnT: 0, ag: 30,
    wounds: 10, ap: 3, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 30, parry: 32, reactions: 1,
    livingMetal: null, reanimation: false, hasTomb: false, trueGrit: false,
    weapon: { name: "Autogun", isMelee: false, dice: 1, sides: 10, flat: 3, pen: 0, rof: 3, fireMode: "semi", tearing: false, proven: 0, gauss: 0, felling: 0, melta: false, corrosive: 0, hyperphase: false, voidSever: false, storm: 0, extreme: 10 }
  },
  "rt-psyker": {
    label: "Человек ВТ · Санкционированный Псайкер (3 750 XP, PR 2, Телекинез/Биомантия)",
    race: "human", xpRate: 1.25,
    ws: 34, bs: 54, s: 32, unnS: 0, t: 36, unnT: 0, ag: 40,
    wounds: 10, ap: 4, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 45, parry: 34, reactions: 1, ep: 2,
    livingMetal: null, reanimation: false, hasTomb: false, trueGrit: false,
    weapon: { name: "Психо-молния PR 2 (W-тест)", isMelee: false, dice: 2, sides: 10, flat: 4, pen: 4, rof: 1, fireMode: "single", tearing: false, proven: 0, gauss: 0, felling: 0, melta: false, corrosive: 0, hyperphase: false, voidSever: false, storm: 0, extreme: 10 }
  },
  "necron-cryptek": {
    label: "Некрон · Ученик Криптека (3 000 XP, CR 1, Полевой Посох-Фокус)",
    race: "necron", xpRate: 1.0,
    ws: 36, bs: 46, s: 32, unnS: 3, t: 45, unnT: 4, ag: 38,
    wounds: 17, ap: 6, superArmour: 0, field: 0, fieldOverload: 0,
    dodge: 44, parry: 36, reactions: 1, ep: 2,
    livingMetal: { dice: 1, sides: 5, flat: 0 },
    reanimation: true, hasTomb: true, trueGrit: false,
    weapon: parseNecronWeapon("Полевой Посох-Фокус (Луч)")
  },
  "terminator-lord": {
    label: "Манекен · Терминатор-Лорд (AP 14, СБ 5, Щит 1–50, T 55 + Unn 4, 28 Ран)",
    race: "astartes", xpRate: 1.0,
    ws: 62, bs: 58, s: 55, unnS: 5, t: 55, unnT: 4, ag: 38,
    wounds: 28, ap: 14, superArmour: 5, field: 50, fieldOverload: 5,
    dodge: 38, parry: 62, reactions: 1,
    livingMetal: null, reanimation: false, hasTomb: false, trueGrit: true,
    weapon: { name: "L. Combi-Melta / Power Fist", isMelee: false, dice: 2, sides: 10, flat: 13, pen: 15, rof: 1, fireMode: "single", tearing: false, proven: 0, gauss: 0, felling: 0, melta: true, corrosive: 0, hyperphase: false, voidSever: false, storm: 0, extreme: 10 }
  }
};

// ── Combat Engine (Single Attack + Full 1v1 Duel) ────────────────────────────
function cloneState(p) {
  return {
    ...p,
    hp: p.wounds,
    crit: 0,
    curAp: p.ap,
    coverAp: p.coverAp || 0,
    curField: p.field,
    epLeft: p.ep || 0,
    hitBonus: Math.min(20, p.hitBonus || 0), // DoomBC team hit cap +20
    regenPaused: false,
    inStasis: false,
    reanimCount: 0,
    reanimSuccesses: 0,
    epSpent: 0,
    dead: false
  };
}

function rollDamageDice(w, attacker) {
  const count = w.dice + (w.tearing ? 1 : 0);
  const rolls = [];
  for (let i = 0; i < count; i++) {
    let r = randInt(w.sides);
    if (w.proven && r < w.proven) r = w.proven;
    rolls.push(r);
  }
  if (w.tearing) {
    rolls.sort((a, b) => a - b);
    rolls.shift();
  }
  const maxDie = Math.max(...rolls);
  let sum = rolls.reduce((a, b) => a + b, 0) + w.flat;
  if (w.isMelee) sum += Math.floor(attacker.s / 10) + (attacker.unnS || 0);
  return { sum, maxDie };
}

function resolveTurnAttack(atk, def) {
  const w = atk.weapon;
  const stat = w.isMelee ? atk.ws : atk.bs;
  const modeMod = w.fireMode === "full" ? -10 : 0;
  const target = stat + modeMod + (atk.hitBonus || 0) - (def.nimble || 0);
  let roll = randInt(100);
  // Auto-spend 1 Fate/Eternity Point to reroll a missed attack
  if (roll > target && roll > 5 && atk.epLeft > 0) {
    atk.epLeft--;
    atk.epSpent++;
    roll = randInt(100);
  }
  if (roll > target && roll > 5) return { hits: 0, dmg: 0 };
  const dos = roll <= 5 && roll > target ? 1 : (1 + Math.floor((target - roll) / 10));

  let hits = 1;
  if (w.fireMode === "semi") hits = Math.min(w.rof, 1 + Math.floor((dos - 1) / 2));
  else if (w.fireMode === "full") hits = Math.min(w.rof, dos);
  if (w.storm) hits *= w.storm;

  // Defender Dodge/Parry (1 reaction per round)
  if (def.reactionsLeft > 0) {
    def.reactionsLeft--;
    const defStat = w.isMelee ? Math.max(def.parry, def.dodge) : def.dodge;
    const dRoll = randInt(100);
    if (dRoll <= defStat || dRoll <= 5) {
      const dDos = 1 + Math.floor(Math.max(0, defStat - dRoll) / 10);
      hits = Math.max(0, hits - dDos);
    }
  }
  if (hits <= 0) return { hits: 0, dmg: 0 };

  let totalDmg = 0;
  let gaussApStrippedThisRound = 0;
  for (let h = 0; h < hits; h++) {
    // Force field save
    if (def.curField > 0) {
      let effField = def.curField;
      if (w.hyperphase) effField = effField < 45 ? 0 : Math.max(0, effField - 20);
      if (w.voidSever) effField = Math.floor(effField / 2);
      if (effField > 0) {
        const fRoll = randInt(100);
        if (def.fieldOverload && fRoll <= def.fieldOverload) def.curField = 0;
        if (fRoll <= effField) continue;
      }
    }

    const { sum: rawBase, maxDie } = rollDamageDice(w, atk);
    let raw = rawBase;
    let pen = w.pen;
    if (w.melta) pen *= 2;

    // Gauss trigger: 8-10 on damage die OR 2+ DoS
    if (w.gauss > 0) {
      const condDie = maxDie >= 8;
      const condDos = dos >= 2;
      if (condDie && condDos || dos >= 4) pen += w.gauss * 2;
      else if (condDie || condDos) pen += w.gauss;
      if ((condDie || condDos) && gaussApStrippedThisRound < 4) {
        const strip = Math.min(w.gauss, 4 - gaussApStrippedThisRound);
        def.curAp = Math.max(0, def.curAp - strip);
        gaussApStrippedThisRound += strip;
      }
    }

    // Super-Armour check BEFORE Pen reductions
    if (def.superArmour >= 3 && pen <= def.superArmour) {
      raw = Math.ceil(raw / 2);
    }

    const effUnnT = Math.max(0, (def.unnT || 0) - (w.felling || 0));
    const tb = Math.floor(def.t / 10) + effUnnT;
    const totalAp = def.curAp + (w.isMelee ? 0 : (def.coverAp || 0));
    const effAp = Math.max(0, totalAp - pen);
    let net = Math.max(0, raw - (effAp + tb));
    if (w.gauss > 0 && maxDie === 10 && net < w.gauss) net = w.gauss;
    if (net <= 0) continue;

    totalDmg += net;
    if (w.melta || w.corrosive > 0) def.regenPaused = true;
    if (def.hp > 0) {
      if (net >= def.hp) {
        let overflow = net - def.hp;
        def.hp = 0;
        if (overflow > 0) {
          if (def.trueGrit) overflow = Math.max(1, overflow - tb);
          def.crit += overflow;
          if (overflow >= 5) def.regenPaused = true;
        }
      } else {
        def.hp -= net;
      }
    } else {
      let cAdd = def.trueGrit ? Math.max(1, net - tb) : net;
      def.crit += cAdd;
      if (cAdd >= 5) def.regenPaused = true;
    }

    if (def.crit >= 9) {
      def.dead = true;
      break;
    }
    if (def.hp <= 0 && !def.reanimation && def.crit >= 7) {
      def.dead = true;
      break;
    }
    if (def.hp <= 0 && def.reanimation && !def.inStasis) {
      def.inStasis = true;
      break;
    }
  }
  return { hits, dmg: totalDmg };
}

function startOfTurn(c) {
  c.reactionsLeft = c.reactions;
  if (c.inStasis && c.reanimation) {
    // Auto-spend 1 Eternity Point on Forced Reconstruction (+20 T and reset repeat penalty) if available
    let bonus = 0;
    if (c.epLeft > 0) {
      c.epLeft--;
      c.epSpent++;
      bonus = 20;
      c.reanimCount = 0;
    }
    const thresh = c.t + 10 + bonus - c.reanimCount * 10;
    const roll = randInt(100);
    c.reanimCount++;
    if (roll <= thresh || roll <= 5) {
      const dos = 1 + Math.floor(Math.max(0, thresh - roll) / 10);
      const tb = Math.floor(c.t / 10) + (c.unnT || 0);
      c.hp = Math.min(c.wounds, tb + randInt(5) + dos);
      c.crit = 0;
      c.inStasis = false;
      c.reanimSuccesses++;
      return "reanimated";
    } else {
      c.dead = true; // phase-out or permadeath without Tomb
      return "failed-reanim";
    }
  }
  if (c.livingMetal && c.hp > 0 && c.hp < c.wounds && !c.regenPaused) {
    let heal = c.livingMetal.flat;
    for (let i = 0; i < c.livingMetal.dice; i++) heal += randInt(c.livingMetal.sides);
    c.hp = Math.min(c.wounds, c.hp + heal);
  }
  c.regenPaused = false;
  return "ok";
}

export function simulateDuel(presetA, presetB, trials = 5000) {
  let winsA = 0, winsB = 0, draws = 0;
  let totalRounds = 0, totalDmgA = 0, totalDmgB = 0, totalReanimA = 0, totalReanimB = 0;

  for (let t = 0; t < trials; t++) {
    const a = cloneState(presetA);
    const b = cloneState(presetB);
    a.reactionsLeft = a.reactions;
    b.reactionsLeft = b.reactions;
    let round = 0;
    const aFirst = (Math.floor(a.ag / 10) + randInt(10)) >= (Math.floor(b.ag / 10) + randInt(10));
    while (!a.dead && !b.dead && round < 20) {
      round++;
      const order = aFirst ? [[a, b, true], [b, a, false]] : [[b, a, false], [a, b, true]];
      for (const [atk, def, isA] of order) {
        if (atk.dead || def.dead) break;
        const st = startOfTurn(atk);
        if (atk.dead) break;
        // If standing up from reanimation, still gets 1 Half Action (standard attack)
        const res = resolveTurnAttack(atk, def);
        if (isA) totalDmgA += res.dmg; else totalDmgB += res.dmg;
        if (def.hp <= 0 && !def.reanimation) def.dead = true;
      }
    }
    totalRounds += round;
    totalReanimA += a.reanimSuccesses;
    totalReanimB += b.reanimSuccesses;
    if (a.dead && !b.dead) winsB++;
    else if (b.dead && !a.dead) winsA++;
    else draws++;
  }

  return {
    trials,
    winRateA: +(winsA / trials * 100).toFixed(1),
    winRateB: +(winsB / trials * 100).toFixed(1),
    drawRate: +(draws / trials * 100).toFixed(1),
    avgRounds: +(totalRounds / trials).toFixed(2),
    dprA: +(totalDmgA / totalRounds).toFixed(2),
    dprB: +(totalDmgB / totalRounds).toFixed(2),
    avgReanimA: +(totalReanimA / trials).toFixed(2),
    avgReanimB: +(totalReanimB / trials).toFixed(2)
  };
}

export function simulateDprBench(attackerPreset, dummyPreset, trials = 5000) {
  let totalDmg = 0, totalRounds = 0, kills = 0;
  for (let t = 0; t < trials; t++) {
    const atk = cloneState(attackerPreset);
    const def = cloneState(dummyPreset);
    let r = 0;
    while (!def.dead && r < 15) {
      r++;
      def.reactionsLeft = def.reactions;
      const res = resolveTurnAttack(atk, def);
      totalDmg += res.dmg;
      if (def.hp <= 0) def.dead = true;
    }
    totalRounds += r;
    if (def.dead) kills++;
  }
  return {
    target: dummyPreset.label,
    dpr: +(totalDmg / totalRounds).toFixed(2),
    ttkRounds: +(totalRounds / trials).toFixed(2),
    killRate: +(kills / trials * 100).toFixed(1)
  };
}

export function simulateSquadVsBoss(partyPresets, bossPreset, trials = 3000) {
  let partyWins = 0, bossWins = 0, draws = 0;
  let totalRounds = 0, totalSurvivors = 0;
  for (let t = 0; t < trials; t++) {
    const party = partyPresets.map(cloneState);
    const boss = cloneState(bossPreset);
    let round = 0;
    while (round < 20 && !boss.dead && party.some(m => !m.dead)) {
      round++;
      boss.reactionsLeft = boss.reactions;
      for (const m of party) {
        if (m.dead || boss.dead) continue;
        startOfTurn(m);
        if (m.dead) continue;
        resolveTurnAttack(m, boss);
        if (boss.hp <= 0 && !boss.reanimation) boss.dead = true;
      }
      if (boss.dead) break;
      startOfTurn(boss);
      if (boss.dead) break;
      // Boss focuses the alive party member with lowest HP
      const target = party.filter(m => !m.dead && !m.inStasis).sort((x, y) => x.hp - y.hp)[0]
        || party.find(m => !m.dead);
      if (target) {
        resolveTurnAttack(boss, target);
        if (target.hp <= 0 && !target.reanimation) target.dead = true;
      }
    }
    totalRounds += round;
    totalSurvivors += party.filter(m => !m.dead).length;
    if (boss.dead) partyWins++;
    else if (party.every(m => m.dead)) bossWins++;
    else draws++;
  }
  return {
    trials,
    partyWinRate: +(partyWins / trials * 100).toFixed(1),
    bossWinRate: +(bossWins / trials * 100).toFixed(1),
    drawRate: +(draws / trials * 100).toFixed(1),
    avgRounds: +(totalRounds / trials).toFixed(2),
    avgSurvivors: +(totalSurvivors / trials).toFixed(2),
    partySize: partyPresets.length
  };
}

function cmdXpCurve(a, b) {
  console.log(`=== XP PROGRESSION CURVE: ${a.label} vs ${b.label} ===`);
  console.log("Base Tier | Build A XP | Build B XP | Delta (B - A)");
  for (const base of [3000, 6000, 9000, 12000, 15000]) {
    const xa = Math.round(base * (a.xpRate || 1));
    const xb = Math.round(base * (b.xpRate || 1));
    const diff = xb - xa;
    console.log(`${String(base).padStart(9)} | ${String(xa).padStart(10)} | ${String(xb).padStart(10)} | ${diff >= 0 ? "+" : ""}${diff} XP`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const [cmd = "list", ...args] = process.argv.slice(2);
  const getOpt = (f, d) => { const i = args.indexOf(f); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
  const trials = Number(getOpt("--trials", "5000")) || 5000;
  const coverAp = Number(getOpt("--cover", "0")) || 0;
  const ep = Number(getOpt("--ep", "0")) || 0;
  const hitBonus = Number(getOpt("--hit-bonus", "0")) || 0;
  const applyMods = (p) => ({
    ...p,
    coverAp: coverAp || p.coverAp || 0,
    ep: ep || p.ep || 0,
    hitBonus: hitBonus || p.hitBonus || 0
  });

  if (cmd === "list") {
    console.log("=== PRESETS ===");
    for (const [k, v] of Object.entries(PRESETS)) {
      console.log(`  ${k.padEnd(22)} ${v.label} | Wpn: ${v.weapon.name} | AP ${v.ap} / T ${v.t}+${v.unnT} / HP ${v.wounds}`);
    }
    console.log(`\nLive Necron weapons available (${NECRON_WEAPONS.length}): ${NECRON_WEAPONS.slice(0, 10).map(w => w.name).join(", ")}, ...`);
  } else if (cmd === "duel") {
    const aKey = getOpt("--a", "necron-envoy");
    const bKey = getOpt("--b", "rt-aristocrat");
    const a = applyMods(PRESETS[aKey] || (() => { throw new Error(`Unknown preset --a ${aKey}`); })());
    const b = applyMods(PRESETS[bKey] || (() => { throw new Error(`Unknown preset --b ${bKey}`); })());
    const wA = getOpt("--weapon-a", null);
    if (wA) a.weapon = parseNecronWeapon(wA);
    const res = simulateDuel(a, b, trials);
    console.log(`=== MONTE CARLO DUEL (${res.trials} trials | cover=${coverAp} AP, ep=${ep}, hitBonus=+${hitBonus}) ===`);
    console.log(`A: ${a.label} [${a.weapon.name}]`);
    console.log(`B: ${b.label} [${b.weapon.name}]`);
    console.log(`Win Rate : A ${res.winRateA}%  vs  B ${res.winRateB}%  (Draws: ${res.drawRate}%)`);
    console.log(`Avg DPR  : A ${res.dprA} dmg/r  |  B ${res.dprB} dmg/r  |  Avg TTK: ${res.avgRounds} rounds`);
    console.log(`Reanim/duel: A ${res.avgReanimA} | B ${res.avgReanimB}`);
  } else if (cmd === "bench") {
    const key = getOpt("--build", "necron-envoy");
    const b = applyMods(PRESETS[key] || (() => { throw new Error(`Unknown preset --build ${key}`); })());
    const wOvr = getOpt("--weapon", null);
    if (wOvr) b.weapon = parseNecronWeapon(wOvr);
    console.log(`=== DPR / TTK BENCHMARK (${trials} trials | cover=${coverAp} AP, ep=${ep}, hitBonus=+${hitBonus}): ${b.label} [${b.weapon.name}] ===`);
    for (const dKey of ["cultist", "rt-aristocrat", "csm-tactical", "terminator-lord"]) {
      const r = simulateDprBench(b, applyMods(PRESETS[dKey]), trials);
      console.log(`  vs ${dKey.padEnd(16)} | DPR=${String(r.dpr).padStart(5)} | TTK=${String(r.ttkRounds).padStart(5)} r | Kill=${r.killRate}%`);
    }
  } else if (cmd === "squad") {
    const partyKeys = getOpt("--party", "rt-aristocrat,rt-tempestus,necron-envoy").split(",").map(s => s.trim()).filter(Boolean);
    const bossKey = getOpt("--boss", "terminator-lord");
    const party = partyKeys.map(k => applyMods(PRESETS[k] || (() => { throw new Error(`Unknown party preset: ${k}`); })()));
    const boss = applyMods(PRESETS[bossKey] || (() => { throw new Error(`Unknown boss preset: ${bossKey}`); })());
    const res = simulateSquadVsBoss(party, boss, Math.min(trials, 5000));
    console.log(`=== SQUAD VS BOSS (${res.trials} trials | cover=${coverAp} AP, ep=${ep}, hitBonus=+${hitBonus}) ===`);
    console.log(`Party (${party.length}): ${partyKeys.join(" + ")}`);
    console.log(`Boss : ${boss.label}`);
    console.log(`Party Win: ${res.partyWinRate}% | Boss Win: ${res.bossWinRate}% | Draws: ${res.drawRate}%`);
    console.log(`Avg TTK: ${res.avgRounds} rounds | Avg Survivors: ${res.avgSurvivors} / ${res.partySize}`);
  } else if (cmd === "xp-curve") {
    const a = PRESETS[getOpt("--a", "necron-envoy")];
    const b = PRESETS[getOpt("--b", "rt-aristocrat")];
    cmdXpCurve(a, b);
  }
}
