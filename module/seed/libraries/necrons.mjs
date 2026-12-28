// module/seed/libraries/necrons.mjs
// ════════════════════════════════════════════════════════════════════════
//  Сидер «Liber Aeternum» (`book: "necrons"`):
//   • Базовые черты Некрон + Панцирный Контур (Астартес), Фрейм (Человек) и 6 Стадий Некрокузнеца;
//   • Черты и таланты всех 24 Элитных Архетипов + 40 Талантов Некронов;
//   • Полный арсенал (73 оружия + 10 гранат → `weapons`), 16 модификаций оружия (→ `weapon-mods`),
//     48 артефактов / аркана / реликвий (→ `gear`), 36 корпусов и узлов Кораблей-Гробниц (→ `ship-components`);
//   • Все 186 Техночар Криптекологии + 12 Антитетических Протоколов → `warhammer-dbc.tech-powers`.
//  (68 аугментик Гл. VI сидируются сидером `implants`, 7 щитов — `shields`, 12 машин и их орудия/черты — `vehicles`/`arsenal`.)
// ════════════════════════════════════════════════════════════════════════
import { registerSeeder, seedMode } from "../runner.mjs";
import {
  CATALOG_WATCH_FILES, WEAPON_SYNC_KEYS, TECH_POWER_SYNC_KEYS, SHIP_COMPONENT_SYNC_KEYS, seedLog,
  _diffSystemFields, _applyEffectsPatch, _withSlug,
  _matchesWantPath, _ensureWeaponFolder, _unlockPack, _fillModLibrary,
  _batchCreate, _batchUpdate
} from "./common.mjs";

import { parseDmg, parseRarity, buildPropResolver, toWeaponDoc } from "../../constants/necrons/weapon-docs.mjs";
function toGrenadeDoc(g, parseProps) {
  const desc = String(g.desc || g.description || "");
  const dmgMatch = desc.match(/(\d+d\d+(?:\s*\+\s*\d+)?\s*(?:E|I|R|X)(?:\([^)]+\))?)/i);
  const { damage, damageType, damageSubtype } = dmgMatch
    ? parseDmg(dmgMatch[1])
    : { damage: "0", damageType: "energy", damageSubtype: "" };
  const penMatch = desc.match(/\bPen\s*(\d+)/i);
  const blastNum = Number(g.blast) || 0;
  const propsTokens = [blastNum > 0 ? `Blast (${blastNum})` : ""];
  const propNames = ["Corrosive", "Gauss", "Anti-Armour", "Wrecker", "Grav", "Graviton", "Haywire", "Rad", "Blinding", "Transdimensional", "Arc", "Shocking", "Solar Flare"];
  for (const pn of propNames) {
    const re = new RegExp(`\\b${pn}(?:\\s*\\(([^)]+)\\))?`, "i");
    const m = desc.match(re);
    if (m) propsTokens.push(m[1] ? `${pn} (${m[1]})` : pn);
  }
  const specialStr = propsTokens.filter(Boolean).join(", ");
  const weaponProps = parseProps(specialStr);
  return {
    name: g.name,
    type: "weapon",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-ankh-relic.webp",
    folder: "Некроны · Гранаты и Заряды",
    system: {
      book: "necrons",
      source: g.source || "Liber Aeternum · Гл. V",
      weaponClass: "thrown",
      weaponType: "exotic",
      range: 0,
      rof_single: 1,
      rof_semi: 0,
      rof_full: 0,
      damage,
      damageType,
      damageSubtype,
      penetration: penMatch ? Number(penMatch[1]) : 0,
      magazineCur: 1,
      magazineMax: 1,
      reload: "—",
      availability: parseRarity(g.rarity, 3),
      quality: "common",
      special: [g.type, specialStr].filter(Boolean).join(" · "),
      weaponProps,
      rangeBands: [],
      description: desc
    }
  };
}

function toWeaponModDoc(m) {
  const isMelee = m.slot === "melee";
  return {
    name: m.name,
    type: "weaponMod",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-enmitic.webp",
    folder: isMelee ? "Некроны · Рукопашное" : "Некроны · Стрелковое",
    system: {
      book: "necrons",
      source: m.source || "Liber Aeternum · Гл. V",
      category: isMelee ? "melee" : "ranged",
      modGroup: isMelee ? "necronMelee" : "necronRanged",
      requirement: m.req ? `${m.req} (Некроны, Liber Aeternum).` : "Оружие Некронов (Liber Aeternum).",
      installedOn: "",
      weight: 0,
      availability: parseRarity(m.rarity, 3),
      quality: "common",
      description: String(m.desc || m.description || ""),
      notes: ""
    }
  };
}

function toGearDoc(a) {
  const rNum = parseRarity(a.rarity, 3);
  const extraMeta = [
    a.restriction ? `[${a.restriction}]` : "",
    a.cr ? `[Конклав CR ${a.cr}${a.bank ? `, Банк ${a.bank}` : ""}${a.lm ? `, ЖМ ${a.lm}` : ""}]` : ""
  ].filter(Boolean).join(" ");
  const fullDesc = `${extraMeta ? `${extraMeta} ` : ""}${a.desc || a.description || ""}`;
  return {
    name: a.name,
    type: "gear",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-ankh-relic.webp",
    folder: a.kind === "relic" ? "Реликвии Некронов" : (a.kind === "arcana" ? "Аркана Конклавов" : "Снаряжение Некронов"),
    system: {
      book: "necrons",
      source: a.source || "Liber Aeternum · Гл. V",
      availability: rNum,
      quality: "common",
      description: fullDesc,
      effect: fullDesc
    }
  };
}

function toTechPowerDoc(p) {
  return {
    name: p.fullName || p.name,
    type: "techPower",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-arcana.webp",
    folder: p.discipline === "antithetic" ? "Криптекология · Антитетика" : `Криптекология · ${p.branch || p.discipline}`,
    system: {
      book: "necrons",
      source: "Liber Aeternum · Гл. IV",
      discipline: p.discipline,
      branch: p.branch || "",
      action: p.action || "Полудействие",
      range: p.range || "—",
      cost: Number(p.cost ?? 1),
      cognitionCost: Number(p.cost ?? 1),
      process: Number(p.process) || 0,
      cryptekCR: Number(p.cr) || 1,
      cryptekTag: p.tag || "theorem",
      test: p.test || "Tech-Use +0",
      xp: Number(p.xp) || 100,
      prereq: p.prereq || "—",
      description: p.description || "",
      effect: p.description || ""
    }
  };
}

const NEC_SHIP_KIND = {
  engine: "drive",
  shield: "voidShield",
  bridge: "bridge",
  crypt: "quarters",
  augur: "augur",
  weapon: "weapon",
  supp: "supplemental"
};

const NEC_SHIP_FOLDER = {
  engine: "Корабли-Гробницы · Двигатели",
  shield: "Корабли-Гробницы · Квантовые Щиты",
  bridge: "Корабли-Гробницы · Мостики",
  crypt: "Корабли-Гробницы · Стазис-Крипты",
  augur: "Корабли-Гробницы · Ауспексы",
  weapon: "Корабли-Гробницы · Вооружение",
  supp: "Корабли-Гробницы · Узлы"
};

function firstInt(str, re, fallback = 0) {
  const m = String(str || "").match(re);
  return m ? Number(m[1]) : fallback;
}

function toShipComponentDoc(c) {
  const kind = NEC_SHIP_KIND[c.cat] || "supplemental";
  const desc = String(c.desc || "");
  const isDrive = kind === "drive";
  const pGen = isDrive ? firstInt(desc, /P\.Gen\s*(\d+)/i, 50) : 0;
  const pUse = isDrive ? 0 : firstInt(desc, /\bP\s*(\d+)/i, 0);
  const spc = firstInt(desc, /\bSPC\s*(\d+)/i, 0);
  const sp = firstInt(c.sp, /(\d+)/, 1);
  const rarity = parseRarity(c.rarity, 2);
  const isWeapon = kind === "weapon";
  const isLance = isWeapon && /Лэнс/i.test(desc);
  const isHangar = isWeapon && /Ангар/i.test(desc);
  const wType = isHangar ? "launchBay" : (isLance ? "lance" : "macrobattery");
  const wDmg = desc.match(/(\d+d\d+(?:\+\d+)?)/i)?.[1] || "";
  const wStr = firstInt(desc, /\bS\s*(\d+)/i, 0);
  const wCrit = firstInt(desc, /\bCrit\s*(\d+)/i, 0);
  const wRng = firstInt(desc, /\bRNG\s*(\d+)/i, 0);
  const dt = kind === "augur" ? firstInt(desc, /\bDT\s*\+?(\d+)/i, 0) : 0;

  return {
    name: c.name,
    type: "component",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-arcana.webp",
    folder: NEC_SHIP_FOLDER[c.cat] || "Корабли-Гробницы · Узлы",
    system: {
      book: "necrons",
      source: "Liber Aeternum · Гл. IX",
      kind,
      power: isDrive ? -pGen : pUse,
      space: spc,
      sp,
      rarity,
      quality: "common",
      hulls: "Корабли-Гробницы Некронов",
      aspects: `SP (Некроны / Чужаки): ${c.sp} · R: ${c.rarity} · Происхождение: ${c.origin || "E"}`,
      description: desc,
      notes: "",
      essential: ["drive", "voidShield", "bridge", "quarters", "augur"].includes(kind),
      external: /External/.test(desc),
      damaged: false,
      lcBonus: firstInt(desc, /\bLC\s*\(\s*\+?(\d+)/i, 0),
      pcBonus: firstInt(desc, /\bPC\s*\(\s*(\d+)/i, 0),
      modChar: kind === "augur" ? "detection" : "",
      modValue: dt,
      augurRange: kind === "augur" ? wRng : 0,
      shipProps: [],
      hull: { shipType: "", spaceMax: 0, powerGen: 0, turnArc: "90°", weaponCapacity: "", hullIntegrity: 0 },
      chars: { speed: 0, manoeuvrability: 0, detection: 0, voidShields: 0, armour: 0, turretRating: 0 },
      weapon: isWeapon
        ? { wType, strength: wStr, damage: wDmg, crit: wCrit, range: wRng, minRange: 0, magazine: 0, arc: "" }
        : { wType: "macrobattery", strength: 0, damage: "", crit: 0, range: 0, arc: "" }
    }
  };
}

function toVoidshipHullDoc(v) {
  const typeMap = {
    Transport: "transport",
    Raider: "raider",
    Frigate: "frigate",
    "Light Cruiser": "lightCruiser",
    Cruiser: "cruiser",
    "Grand Cruiser": "grandCruiser",
    Battleship: "battleship"
  };
  return {
    name: v.name,
    type: "component",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-ankh-relic.webp",
    folder: "Корабли-Гробницы · Корпуса",
    system: {
      book: "necrons",
      source: v.source || "Liber Aeternum · Гл. IX",
      kind: "hull",
      power: 0,
      space: 0,
      sp: Number(v.sp) || 40,
      rarity: parseRarity(v.rarity, 2),
      quality: "common",
      hulls: v.type || "",
      aspects: `Длина ${v.length}, Масса ${v.mass}, Легион ${v.legion}, Живой Металл +${v.livingMetalHi} HI/СХ. ${v.traits || ""}`,
      description: `${v.name} (${v.en}). Слоты вооружения: ${v.slots}. Черты: ${v.traits}. Готовый корпус: ${v.readySp} SP.`,
      notes: "",
      essential: true,
      external: false,
      damaged: false,
      lcBonus: 0,
      pcBonus: 0,
      modChar: "",
      modValue: 0,
      shipProps: [],
      hull: {
        shipType: typeMap[v.type] || "cruiser",
        headway: Number(v.hdw) || 7,
        people: v.legion || "",
        spaceMax: Number(v.spc) || 50,
        powerGen: 0,
        turnArc: v.turn || "45°",
        weaponCapacity: v.slots || "",
        hullIntegrity: Number(v.hi) || 60
      },
      chars: {
        speed: Number(v.spd) || 8,
        manoeuvrability: Number(v.mn) || 15,
        detection: Number(v.dt) || 14,
        voidShields: 0,
        armour: Number(v.arm) || 20,
        turretRating: Number(v.tr) || 2
      },
      weapon: { wType: "macrobattery", strength: 0, damage: "", crit: 0, range: 0, arc: "" }
    }
  };
}

// Идемпотентное обновление поставляемых компендиумов. Мировые предметы и копии игроков не затрагиваются.
export function patch920(doc,want,original,core=false) {
  const f=doc.flags?.["warhammer-dbc"];
  if (f?.lockSync || f?.manualFields || doc.name!==want.name || (want.type && doc.type!==want.type)) return {};
  const old=doc.toObject?.().system || doc.system || {};
  const s=want.system, patch={};
  if (!s || s.book!=="necrons") return patch;
  const eq=(v,b)=>JSON.stringify(v)===JSON.stringify(b);
  const set=(k,v)=>{ if (v!==undefined && !eq(old[k],v)) patch["system."+k]=v; };
  if (old.book!=="necrons") {
    const elite=((s.source || "").startsWith("Элитный архетип") && old.source===s.source) ||
      ((s.specialization||"").startsWith("Элитный архетип") && old.specialization===s.specialization && !old.book);
    const aug=doc.type==="implant" && old.category==="necrodermal" && old.book==="noctis";
    const blank=core && !old.source && !old.description && !old.benefit && !old.book;
    if (!elite && !aug && !blank) return patch;
    set("book","necrons");
    if (blank) for (const k of ["description","benefit","source"]) set(k,s[k]);
    if (!aug) return patch;
    if (!old.source) set("source",s.source);
    // В ранних компендиумах 15 узлов сохранили текст Liber Noctis.
    // Сверяем каждое поле с исходной версией, как при повторном входе.
  }
  if (original) for (const [k,v] of Object.entries(original)) if (eq(old[k],v)) set(k,s[k]);
  if (doc.type==="weapon" && Array.isArray(old.weaponProps) && s.weaponProps?.some(p=>p.key==="arc" && p.rating2Text)) {
    const next=old.weaponProps.map(p=>{
      const arc=s.weaponProps.find(v=>v.key==="arc" && v.rating===p.rating && v.rating2===p.rating2);
      if (p.key!=="arc" || p.rating2Text || !arc?.rating2Text || !String(old.special||"").includes(arc.rating2Text)) return p;
      return {...p,rating2Text:arc.rating2Text};
    });
    set("weaponProps",next);
  }
  if (doc.type==="techPower" && s.cost===0 && old.cost===1 && old.cryptekTag===s.cryptekTag) {
    set("cost",0);
    if (old.cognitionCost===1) set("cognitionCost",0);
  }
  return patch;
}

async function repair920(libraries,core) {
  const {ORIGINAL}=await import("../../constants/necrons/v920.mjs");
  const names=new Set(core.map(d=>d.name));
  for (const [key,list] of Object.entries(libraries)) {
    const pack=game.packs.get("warhammer-dbc."+key);
    if (!pack) continue;
    const byName=new Map(list.map(d=>[d.name,d]));
    const updates=[];
    for (const doc of await pack.getDocuments()) {
      const want=byName.get(doc.name);
      if (!want) continue;
      const diff=patch920(doc,want,ORIGINAL[doc.name],names.has(doc.name));
      if (Object.keys(diff).length) updates.push({_id:doc.id,...diff});
    }
    if (!updates.length) continue;
    await _unlockPack(pack);
    await _batchUpdate(Item,updates,pack);
    seedMode.changed+=updates.length;
  }
}

export function registerNecronsSeeder() {
  registerSeeder("necrons", [
    "necrons/core.mjs", "necrons/chargen.mjs", "necrons/talents.mjs",
    "necrons/elites.mjs", "necrons/elites-necrosmith.mjs", "necrons/arsenal.mjs",
    "necrons/arcana.mjs", "necrons/arcana-powers.mjs", "necrons/augments.mjs",
    "necrons/weapon-docs.mjs", "necrons/v920.mjs", "necrons/bestiary.mjs", "necrons/ships.mjs", "elite-archetypes.mjs",
    ...CATALOG_WATCH_FILES
  ], async () => {
    if (!game.user.isGM) return;
    const [CORE, EL, TAL, ARS, ARC, SHIPS, { ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY }, { WEAPON_PROPERTIES }] = await Promise.all([
      import("../../constants/necrons/core.mjs"),
      import("../../constants/necrons/elites.mjs"),
      import("../../constants/necrons/talents.mjs"),
      import("../../constants/necrons/arsenal.mjs"),
      import("../../constants/necrons/arcana.mjs"),
      import("../../constants/necrons/ships.mjs"),
      import("../../constants/elite-archetypes.mjs"),
      import("../../constants/weapon-properties.mjs")
    ]);

    const parseProps = buildPropResolver(WEAPON_PROPERTIES);
    const necEliteNames = new Set(EL.NECRON_ELITES.map(e => e.name));

    await _fillModLibrary("warhammer-dbc.traits", [
      ...CORE.NECRON_CORE_TRAITS_LIBRARY,
      EL.NECRO_FRAME_TRAIT,
      EL.NECRO_CARAPACE_TRAIT,
      ...EL.NECRO_STAGE_TRAITS,
      ...ELITE_TRAITS_LIBRARY.filter(t => necEliteNames.has(t.folder))
    ]);
    await _fillModLibrary("warhammer-dbc.talents", [
      ...TAL.NECRON_TALENT_ITEMS,
      ...ELITE_TALENTS_LIBRARY.filter(t => necEliteNames.has(t.folder))
    ]);
    await _fillModLibrary("warhammer-dbc.weapon-mods", ARS.NECRON_WEAPON_MODS.map(toWeaponModDoc));
    await _fillModLibrary(
      "warhammer-dbc.gear",
      ARS.NECRON_ARTIFACTS.filter(a => a.kind !== "mod" && a.kind !== "grenade").map(toGearDoc)
    );

    const weaponDocs = [
      ...ARS.NECRON_WEAPONS.map(w => toWeaponDoc(w, parseProps)),
      ...ARS.NECRON_GRENADES.map(g => toGrenadeDoc(g, parseProps))
    ];
    const powerDocs = [...ARC.ALL_CRYPTEK_POWERS, ...ARC.CRYPTEK_ANTITHETICS].map(toTechPowerDoc);
    const shipDocs = [
      ...SHIPS.NECRON_VOIDSHIPS.map(toVoidshipHullDoc),
      ...SHIPS.NECRON_SHIP_COMPONENTS.map(toShipComponentDoc)
    ];

    const {NECRO_IMPLANTS}=await import("../../constants/necro-implants.mjs");
    await repair920({
      traits:[...ELITE_TRAITS_LIBRARY.filter(t=>necEliteNames.has(t.folder)),...CORE.NECRON_CORE_TRAITS_LIBRARY],
      talents:[...ELITE_TALENTS_LIBRARY.filter(t=>necEliteNames.has(t.folder)),...TAL.NECRON_TALENT_ITEMS],
      implants:NECRO_IMPLANTS,weapons:weaponDocs,"tech-powers":powerDocs,"ship-components":shipDocs,
      shields:ARS.NECRON_SHIELDS.map(t=>({name:t.name,type:"forcefield",system:{book:"necrons",ratingMax:t.rating}}))
    },CORE.NECRON_CORE_TRAITS_LIBRARY);
    const failures = [];
    for (const [packId, list, syncKeys, defType] of [
      ["warhammer-dbc.weapons", weaponDocs, WEAPON_SYNC_KEYS, "weapon"],
      ["warhammer-dbc.tech-powers", powerDocs, TECH_POWER_SYNC_KEYS, "techPower"],
      ["warhammer-dbc.ship-components", shipDocs, SHIP_COMPONENT_SYNC_KEYS, "component"]
    ]) {
      try {
        const pack = game.packs.get(packId);
        if (!pack) continue;
        const cache = {};
        if (!seedMode.sync) {
          const index = await pack.getIndex();
          const have = new Set(index.map(e => e.name));
          const missing = list.filter(d => !have.has(d.name));
          if (!missing.length) continue;
          await _unlockPack(pack);
          const toAdd = [];
          for (const d of missing) {
            const sys = defType === "weapon" ? _withSlug(d, "weapon") : d.system;
            toAdd.push({ name: d.name, type: d.type, img: d.img, folder: await _ensureWeaponFolder(pack, d.folder, cache), system: sys });
          }
          await _batchCreate(Item, toAdd, pack);
          seedMode.changed += toAdd.length;
          seedLog(`Warhammer DBC | Liber Aeternum → ${packId}: добавлено ${toAdd.length}.`);
          continue;
        }
        await _unlockPack(pack);
        const docs = await pack.getDocuments();
        const byName = new Map(docs.map(d => [d.name, d]));
        const toAdd = [], toUpdate = [];
        for (const d of list) {
          const wantSys = defType === "weapon" ? _withSlug(d, "weapon") : (d.system || {});
          const ex = byName.get(d.name);
          if (!ex) {
            toAdd.push({ name: d.name, type: d.type, img: d.img, folder: await _ensureWeaponFolder(pack, d.folder, cache), system: wantSys });
            continue;
          }
          const upd = { _id: ex.id };
          if (d.folder && !_matchesWantPath(pack, ex, d.folder)) {
            upd.folder = await _ensureWeaponFolder(pack, d.folder, cache);
          }
          _diffSystemFields(ex.system, wantSys, syncKeys, upd, defType);
          if (defType === "techPower" && !("system.effects" in upd)) {
            _applyEffectsPatch(ex.system?.effects, wantSys.effects, upd, "techPower");
          }
          if (Object.keys(upd).length > 1) toUpdate.push(upd);
        }
        if (toAdd.length) { await _batchCreate(Item, toAdd, pack); seedMode.changed += toAdd.length; }
        if (toUpdate.length) { await _batchUpdate(Item, toUpdate, pack); seedMode.changed += toUpdate.length; }
        if (toAdd.length || toUpdate.length) {
          seedLog(`Warhammer DBC | Liber Aeternum → ${packId}: добавлено ${toAdd.length}, обновлено ${toUpdate.length}.`);
        }
      } catch (e) {
        console.error(`Warhammer DBC | Liber Aeternum → ${packId}:`, e);
        failures.push(e);
      }
    }
    if (failures.length) throw failures[0];
  });
}
