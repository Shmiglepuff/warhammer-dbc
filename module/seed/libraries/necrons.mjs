// module/seed/libraries/necrons.mjs
// ════════════════════════════════════════════════════════════════════════
//  Сидер «Liber Aeternum» (`book: "necrons"`):
//   • Базовые черты Некрон + Панцирный Контур (Астартес), Фрейм (Человек) и 6 Стадий Некрокузнеца;
//   • Черты и 230 талантов всех 24 Элитных Архетипов + 40 Талантов Некронов;
//   • Полный арсенал (73 оружия + 10 гранат), 16 модификаций, 48 артефактов/аркана/реликвий;
//   • Все 186 Техночар Криптекологии + 12 Антитетических Протоколов → `warhammer-dbc.tech-powers`.
//  (68 аугментик Гл. VI сидируются общим сидером `implants`, 7 щитов — `shields`, 12 машин — `vehicles`.)
// ════════════════════════════════════════════════════════════════════════
import { registerSeeder, seedMode } from "../runner.mjs";
import {
  CATALOG_WATCH_FILES, WEAPON_SYNC_KEYS, TECH_POWER_SYNC_KEYS, seedLog,
  _diffSystemFields, _applyEffectsPatch, _withSlug,
  _matchesWantPath, _ensureWeaponFolder, _unlockPack, _fillModLibrary,
  _batchCreate, _batchUpdate
} from "./common.mjs";

function parseRof(rof) {
  const parts = String(rof || "1/—/—").split("/").map(p => {
    const n = Number(String(p).replace(/[^0-9]/g, ""));
    return Number.isFinite(n) ? n : 0;
  });
  return { single: parts[0] || 0, semi: parts[1] || 0, full: parts[2] || 0 };
}

function parseDmg(dmg) {
  const raw = String(dmg || "1d10 E").trim();
  const typeMatch = raw.match(/\b(E|I|R|X)\b/i);
  const map = { E: "energy", I: "impact", R: "rending", X: "explosive" };
  return {
    damage: raw.replace(/\s*(?:\b[EIRX]\b|\([^)]+\))/gi, "").trim() || "1d10",
    damageType: map[(typeMatch?.[1] || "E").toUpperCase()] || "energy"
  };
}

function toWeaponDoc(w) {
  const { damage, damageType } = parseDmg(w.damage);
  const rof = parseRof(w.rof);
  const isMelee = /melee|ближн/i.test(String(w.weaponClass || w.category || ""));
  const rNum = Number(String(w.rarity || "").match(/R(\d+)/i)?.[1]) || 3;
  return {
    name: w.name,
    type: "weapon",
    img: isMelee ? "systems/warhammer-dbc/assets/necron-icons/ic-enmitic.webp" : "systems/warhammer-dbc/assets/necron-icons/ic-tesla.webp",
    folder: `Некроны (${w.category || (isMelee ? "Ближний бой" : "Стрелковое")})`,
    system: {
      book: "necrons",
      source: w.source || "Liber Aeternum · Гл. V",
      weaponClass: isMelee ? "melee" : (/heavy|тяж/i.test(String(w.weaponClass)) ? "heavy" : (/pistol|пистол/i.test(String(w.weaponClass)) ? "pistol" : (/thrown|гран/i.test(String(w.weaponClass)) ? "thrown" : "basic"))),
      weaponType: "exotic",
      range: Number(String(w.range || "").match(/\d+/)?.[0]) || 0,
      rof_single: rof.single,
      rof_semi: rof.semi,
      rof_full: rof.full,
      damage,
      damageType,
      penetration: Number(w.pen) || 0,
      magazineCur: Number(w.clip) || 0,
      magazineMax: Number(w.clip) || 0,
      reload: String(w.reload || "—"),
      availability: rNum,
      special: Array.isArray(w.properties) ? w.properties.join(", ") : String(w.properties || ""),
      description: String(w.description || "")
    }
  };
}

function toGearDoc(a) {
  const rNum = Number(String(a.rarity || "").match(/R(\d+)/i)?.[1]) || 3;
  return {
    name: a.name,
    type: "gear",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-ankh-relic.webp",
    folder: a.kind === "relic" ? "Реликвии Некронов" : (a.kind === "arcana" ? "Аркана Конклавов" : "Снаряжение Некронов"),
    system: {
      book: "necrons",
      source: a.source || "Liber Aeternum",
      availability: rNum,
      description: `${a.restriction ? `[${a.restriction}] ` : ""}${a.desc || a.description || ""}`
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
      cost: Number(p.cost) || 1,
      cognitionCost: Number(p.cost) || 1,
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

export function registerNecronsSeeder() {
  registerSeeder("necrons", [
    "necrons/core.mjs", "necrons/chargen.mjs", "necrons/talents.mjs",
    "necrons/elites.mjs", "necrons/elites-necrosmith.mjs", "necrons/arsenal.mjs",
    "necrons/arcana.mjs", "necrons/arcana-powers.mjs", "necrons/augments.mjs",
    "necrons/bestiary.mjs", "necrons/ships.mjs", "elite-archetypes.mjs",
    ...CATALOG_WATCH_FILES
  ], async () => {
    if (!game.user.isGM) return;
    const CORE = await import("../../constants/necrons/core.mjs");
    const EL   = await import("../../constants/necrons/elites.mjs");
    const TAL  = await import("../../constants/necrons/talents.mjs");
    const ARS  = await import("../../constants/necrons/arsenal.mjs");
    const ARC  = await import("../../constants/necrons/arcana.mjs");
    const { ELITE_TALENTS_LIBRARY, ELITE_TRAITS_LIBRARY } = await import("../../constants/elite-archetypes.mjs");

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
    await _fillModLibrary("warhammer-dbc.gear", ARS.NECRON_ARTIFACTS.map(toGearDoc));

    const weaponDocs = [...ARS.NECRON_WEAPONS, ...ARS.NECRON_GRENADES].map(toWeaponDoc);
    const powerDocs = [...ARC.ALL_CRYPTEK_POWERS, ...ARC.CRYPTEK_ANTITHETICS].map(toTechPowerDoc);

    const failures = [];
    for (const [packId, list, syncKeys, defType] of [
      ["warhammer-dbc.weapons", weaponDocs, WEAPON_SYNC_KEYS, "weapon"],
      ["warhammer-dbc.tech-powers", powerDocs, TECH_POWER_SYNC_KEYS, "techPower"]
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
