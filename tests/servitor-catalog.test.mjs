import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SERVITOR_REFLASH_CATALOG as catalog, getServitorVariant, resolveServitorVariants as resolve
} from "../module/constants/mechanicum-servitors.mjs";
import { MECHANICUM_BESTIARY as bestiary } from "../module/constants/mechanicum-bestiary.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../module/constants/skills.mjs";

// Эталоны — «Арсенал Механикум», книга 13, снимок 712c412f060cf29e.
// Номера абзацев относятся к текстовому индексу этого снимка.
const npc = name => bestiary.find(n => n.name.startsWith(name + " / "));
const plan = (id, opts) => {
  const r = resolve([id], opts);
  assert.ok(r.ok, r.error);
  return r.variants[0];
};
const equipment = (profile, type) => profile.addEquipment.filter(i => i.type === type);
const weapons = profile => equipment(profile, "weapon");
const tracked = profile => equipment(profile, "implant").filter(i => i.name.includes("Tracked"));

test("Механикум — каждая комплектация разрешается в данные предметов, без строковых описаний вместо оружия", () => {
  assert.equal(new Set(catalog.map(v => v.id)).size, 58);
  for (const v of catalog) {
    for (const opts of [{}, ...v.options.flatMap(o => o.values.map(x => ({[o.key]:x.value})))]) {
      const current = plan(v.id, opts);
      assert.equal(current.addWeapons, undefined, v.id);
      for (const item of current.addEquipment) {
        assert.ok(item.name && item.type && item.system, v.id);
        assert.doesNotMatch(item.name, / ИЛИ |^\d+×/);
        if (item.type === "weapon") {
          assert.ok(item.system.weaponClass, item.name);
          assert.ok(Array.isArray(item.system.weaponProps), item.name);
        }
      }
      for (const key of Object.keys(current.addSkills || {})) assert.ok(SKILLS_DEF[key], key);
      for (const skill of current.addGroupSkills || []) assert.ok(GROUP_SKILLS_DEF[skill.group], skill.group);
    }
    for (const id of v.incompatible) {
      assert.ok(getServitorVariant(id).incompatible.includes(v.id), id + " ↔ " + v.id);
      assert.equal(resolve([v.id, id]).ok, false);
    }
  }
});

test("Профили НПС — штатные специализации и ранги, сопоставленные с таблицами книги", () => {
  // 768, 885–945, 1208–1272, 1927–1940, 2952–2972
  const combat = npc("Armed Servitor");
  assert.equal(combat.system.characteristics.s.base, 50); // в DOCX 7 — верхний индекс
  assert.ok(combat.kit.some(k => k.inline?.name.startsWith("Unnatural S (2)")));
  const worker = npc("Labor Servitor");
  assert.equal(worker.system.groupSkills.trade[0].specialty, "Техномат");
  assert.equal(worker.system.groupSkills.trade[0].rank, "trained");
  assert.equal(worker.system.groupSkills.commonLore[0].rank, "knows");
  assert.equal(npc("Archivid").system.skills.interrogate.rank, "veteran");
  assert.equal(npc("Cherub").system.skills.awareness.rank, "veteran");
  const samech = npc("Samech Redemption Servitor").system;
  assert.equal(samech.skills.techUse.char, "per");
  assert.equal(samech.skills.techUse.rank, "veteran");
  assert.equal(samech.groupSkills.trade.filter(sk => sk.char === "per" && sk.rank === "veteran").length, 3);
});

test("Совместимость — запреты, абсолютная редкость и особенности сочетаний (§§966–1062)", () => {
  for (const ids of [
    ["armed-pugnis","armed-pugnis"], ["armed-pugnis","labor-loaded"],
    ["armed-pugnis","armed-incendio"], ["armed-herakles","armed-jupiter"],
    ["armed-clade-breacher","armed-warden"], ["armed-jotunn","armed-warden"],
    ["armed-x","armed-kataphron-destroyer"], ["armed-warden","armed-herakles"],
    ["armed-clade-technomedic","armed-clade-breacher"],
    ["raptor-psyber-raven","raptor-psyber-eagle"], ["skull-null","skull-mimir"],
    ["invalid"]
  ]) {
    assert.equal(resolve(ids).ok, false, ids.join(", "));
    assert.equal(resolve(ids.toReversed()).ok, false);
  }
  assert.equal(resolve([]).ok, true);
  assert.equal(resolve(["armed-clipeus","armed-herakles"]).raritySet, 3);
  assert.equal(resolve(["armed-tractoris","armed-herakles"]).raritySet, 3);
  assert.equal(resolve(["armed-warden","armed-incendio"]).rarityDelta, 4);
  const a = resolve(["armed-arco-eviscerator","armed-pugnis"]);
  assert.ok(a.ok);
  assert.deepEqual(a, resolve(["armed-pugnis","armed-arco-eviscerator"]));
});

test("Пугнис, Юпитерианский и Клипей — опциональное оружие отдельно от имплантов (§§966–1001)", () => {
  const bare = plan("armed-pugnis");
  assert.deepEqual(bare.setChars, {bs:10,ws:35});
  assert.equal(bare.addEquipment.length, 0);
  assert.equal(weapons(plan("armed-jupiter", {weaponArms:"2"})).length, 0);
  const armed = plan("armed-pugnis", {weaponArms:"2",pugnisArms:"1"});
  assert.equal(equipment(armed,"implant").length, 2);
  assert.equal(weapons(armed).length, 1);
  assert.equal(weapons(armed)[0].system.damage,"1d10+14");
  const shield = plan("armed-clipeus",{clipeusGladius:"yes"});
  assert.equal(equipment(shield, "forcefield")[0].system.ratingMax,35);
  assert.equal(weapons(shield)[0].system.penetration,5);
  assert.equal(resolve(["armed-jupiter"],{weaponArms:3}).ok, false);
});

test("Сдвоенное оружие, полная Клада, Тракторис и Маска Смерти (§§985–1052)", () => {
  const burners = weapons(plan("armed-incendio"));
  assert.equal(burners.length, 2);
  assert.equal(burners[0].system.magazineCur,6);
  burners[0].system.magazineCur--;
  assert.equal(burners[1].system.magazineCur,6);
  assert.equal(weapons(plan("armed-incendio"))[0].system.magazineCur,6);
  const clade = plan("armed-clade-breacher", {fullClade:"yes"});
  assert.equal(clade.addChars.bs,5);
  assert.equal(clade.addChars.wp,undefined);
  assert.equal(weapons(clade)[0].system.damage,"5d10+10");
  assert.equal(weapons(plan("armed-clade-breacher"))[0].system.damage,"4d10+10");
  const medic = plan("armed-clade-technomedic",{fullClade:"yes"});
  assert.ok(medic.addTalents.includes("Master Chirurgeon"));
  assert.equal(medic.addSkills.medicae,"veteran");
  assert.equal(plan("armed-clade-technomedic").addTalents.includes("Master Chirurgeon"),false);
  const primaris = plan("armed-tractoris",{tractorisPrimaris:"yes",tractorisPlates:"yes"});
  assert.equal(primaris.addAp,1);
  assert.equal(primaris.addApByLocation.body,3);
  assert.ok(primaris.addTraits.includes("Unnatural S (6)"));
  const spawn = plan("armed-deathmask");
  assert.equal(spawn.setChars.wp,10);
  assert.equal(spawn.setMachine,6);
  const tzeentch = plan("armed-deathmask",{deathmaskOwner:"polix",deathmaskTzeentch:"yes"});
  assert.equal(tzeentch.raritySet,2);
  assert.notEqual(tzeentch.setChars.wp,10);
});

test("Йотун и Катафроны — обе руки, броня и исключение для гусениц (§§1059–1195)", () => {
  const breacher = plan("armed-kataphron-breacher",{breacherLeft:"torsion",breacherRight:"hydraulic"});
  assert.equal(tracked(breacher).length,1);
  assert.deepEqual(weapons(breacher).map(i => i.system.penetration),[0,30]);
  assert.ok(weapons(breacher).every(i => i.system.equipped));
  assert.equal(equipment(breacher,"armor")[0].system.body,10);
  const combo = resolve(["armed-jotunn","armed-kataphron-destroyer"],
    {destroyerRight:"plasma",destroyerLeft:"cognis",kataphronLobotomy:"yes"});
  assert.equal(combo.rarityDelta,4);
  const destroyer = combo.variants.at(-1);
  assert.equal(destroyer.setWounds,40);
  assert.equal(tracked(destroyer).length,0);
  assert.deepEqual(weapons(destroyer).map(i => i.system.magazineMax),[96,8]);
  assert.ok(destroyer.addTraits.includes("Полная лоботомия"));
});

test("Трудовые программы — фиксированные специализации, грузчики и охрана (§§1303–1324)", () => {
  assert.equal(plan("labor-heavy-repair").addGroupSkills[0].rank,"veteran");
  const hunter = plan("labor-hunter");
  assert.equal(hunter.setChars.int,40);
  assert.equal(hunter.addGroupSkills.length,4);
  assert.ok(hunter.addGroupSkills.every(s => s.rank === "veteran"));
  assert.equal(plan("labor-munitorum-runner").addSpeed,3);
  assert.equal(plan("labor-imp").addPushBonus,6);
  const guard = resolve(["labor-munitorum-guard"],{guardProgram:"armed-pugnis"});
  assert.equal(guard.rarityDelta,3);
  assert.equal(guard.variants[1].setChars.ws,35);
  assert.equal(resolve(["labor-munitorum-guard"],{guardProgram:"armed-clipeus"}).ok,false);
});

test("Механизмы — региональные цены, воля донора и повторяемое оснащение (§§1719–1837, 3076, 3453)", () => {
  const skull = resolve(["skull-null","skull-multi"], {inquisition:"yes",skullDonorWp:44,skullArms:12});
  assert.equal(skull.raritySet,15);
  assert.equal(skull.variants[0].setChars.wp,44);
  assert.equal(resolve(["skull-multi"],{skullArms:0}).ok,false);
  assert.equal(resolve(["skull-multi"],{skullArms:"1.2"}).ok,false);
  assert.equal(plan("mastiff-hardcase",{fromNecromunda:"yes"}).raritySet,3);
  assert.equal(plan("skull-dominator",{ironHands:"yes"}).addSkills.awareness,"expert");
  assert.equal(plan("redemption-reclaimer",{samechRegion:"jericho"}).raritySet,3);
  assert.equal(plan("techmite-exovator",{techmiteRegion:"squats",techmiteFrame:"wheels"}).setSpeed,9);
});
