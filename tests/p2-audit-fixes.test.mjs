import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { resolveHitScan } from "../module/ui/hit-scan/index.mjs";
import { computeSupplyNetwork, computeShipResupplyCost } from "../module/apps/protectorate-engine.mjs";
import { getCriticalEffect } from "../critical-tables.mjs";
import { SUBRACE_DATA, RACES } from "../module/constants/races.mjs";
import { GREATER_GIFTS, HERALD_GIFTS } from "../module/constants/demon-mechanics.mjs";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { LEGIONS } from "../module/constants/legions.mjs";
import { forgeCatalog } from "../module/constants/bestiary-forge.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("P2-1: hit-scan не считает Чёрный Панцирь/естественную броню экипированной бронёй и корректно выбирает женский голый силуэт", () => {
  const unarmoredAstartes = {
    id: "a1",
    type: "character",
    system: {
      race: "spaceMarine",
      bodyType: "male",
      absorption: { armorOnly: { head: 0, body: 2, leftArm: 2, rightArm: 2, leftLeg: 2, rightLeg: 2 } }
    },
    items: [
      { id: "t1", type: "trait", name: "Black Carapace / Чёрный Панцирь", system: {} }
    ]
  };
  const scan1 = resolveHitScan(unarmoredAstartes);
  assert.equal(scan1.isArmored, false, "Чёрный панцирь без надетой брони не должен включать бронированный скан");

  const femalePsyker = {
    id: "a2",
    type: "character",
    system: {
      race: "human",
      bodyType: "female",
      archetype: "Псайкер",
      psyker: { rating: 3 },
      absorption: { armorOnly: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 } }
    },
    items: []
  };
  const scan2 = resolveHitScan(femalePsyker);
  assert.equal(scan2.isArmored, false);
  assert.ok(scan2.src.includes("female-bare"), `Женский псайкер без брони должен получать женский силуэт, а не ${scan2.src}`);
});

test("P2-1: cogitator-audio без устаревшего renderChatMessage, veil.hbs без опечатки waring, tarot.hbs удалён, CSS-токены определены", () => {
  const audioSrc = fs.readFileSync(path.join(ROOT, "module/ui/cogitator-audio.mjs"), "utf8");
  assert.equal(/Hooks\.on\(\s*["']renderChatMessage["']/.test(audioSrc), false, "Устаревший хук renderChatMessage должен быть удалён");

  const veilHbs = fs.readFileSync(path.join(ROOT, "templates/apps/veil.hbs"), "utf8");
  assert.equal(veilHbs.includes('veilIcon "warn"'), false, "Опечатка veilIcon \"warn\" должна быть исправлена на \"warning\"");
  assert.equal(fs.existsSync(path.join(ROOT, "templates/apps/tarot.hbs")), false, "Мёртвый шаблон tarot.hbs должен быть удалён");

  const tokensCss = fs.readFileSync(path.join(ROOT, "styles/themes/tokens.css"), "utf8");
  for (const tok of ["--c-3a2810", "--c-c8bea8", "--cr-072116", "--cr-1a160a", "--cr-ffe08a", "--cr-b8862a"]) {
    assert.ok(tokensCss.includes(tok), `CSS-токен ${tok} должен быть определён в tokens.css`);
  }
});

test("P2-2: Протекторат блокирует снабжение от осаждённой столицы и учитывает производный maxSupplies", () => {
  const net = computeSupplyNetwork({
    systemIds: ["cap", "col"],
    routes: [{ id: "r1", a: "cap", b: "col", kind: "stable" }],
    capitalSysId: "cap",
    crises: [{ id: "cr1", sysId: "cap", kind: "blockade", effect: { blockaded: true } }]
  });
  assert.equal(net.bySystem.col.connected, false, "Осаждённая столица не должна раздавать линии снабжения в соседние системы");

  const cost = computeShipResupplyCost(10, null, 20);
  assert.equal(cost.months, 10, `Дозаправка с 10 до 20 должна считать 10 мес., получено ${cost.months}`);
});

test("P2-3: Каталоги чисты — бестиарий без wrack/mandrake в race, 0 гомоглифов в критах, Pact Stage разведены, aeldari-vehicles-ext удалён", () => {
  assert.equal(fs.existsSync(path.join(ROOT, "module/constants/aeldari-vehicles-ext.mjs")), false, "Мёртвый aeldari-vehicles-ext.mjs должен быть удалён");

  const bestiary = forgeCatalog();
  const badRace = bestiary.filter(n => n.race === "wrack" || n.race === "mandrake");
  assert.equal(badRace.length, 0, "Wrack/Mandrake NPC обязаны иметь race:'drukhari' + subrace");

  assert.ok(Array.isArray(SUBRACE_DATA.wrack?.archOnly) && SUBRACE_DATA.wrack.archOnly.length > 0);
  const hqGifts = RACES.harlequin?.traits?.find(t => /Дары Цегораха/.test(t.name));
  assert.ok(hqGifts?.effects?.charBonuses?.some(b => b.stat === "wp" && b.value === 2));
  assert.equal(RACES.harlequin?.traits?.some(t => t.effects?.initMod === 6), false);
  assert.equal(RACES.harlequin?.traits?.some(t => /Distorted Body/.test(t.name)), false);

  // Критические таблицы принимают английские ключи локаций и возвращают null для NaN
  const headCrit = getCriticalEffect("energy", "head", 3);
  assert.ok(typeof headCrit === "string" && headCrit.length > 0);
  assert.equal(getCriticalEffect("energy", "head", Number.NaN), null);

  // Дары демонов не содержат PDF-мусора
  const allGifts = [...Object.values(HERALD_GIFTS || {}), ...Object.values(GREATER_GIFTS || {})];
  assert.equal(allGifts.some(g => /Демонические Герольды|Поведение:/.test(g.desc || "")), false);

  // Разведены коллизии Pact Stage 1..5
  const pactNames = [];
  for (const el of ELITE_ARCHETYPES) {
    for (const t of (el.talents || [])) {
      if (/Pact Stage/i.test(t.name)) pactNames.push(t.name);
    }
  }
  assert.equal(pactNames.length, new Set(pactNames).size, "Названия талантов Pact Stage 1..5 обязаны быть уникальными");

  // Death Spectres (орден-наследник XIX Гвардии Ворона) — исправленные имена талантов
  const allChapters = LEGIONS.flatMap(l => [l, ...(l.chapters || [])]);
  const ds = allChapters.find(l => /Death Spectres|Призраки Смерти/i.test(`${l.name || ""} ${l.ru || ""} ${l.en || ""}`));
  assert.ok(ds, "Орден Призраки Смерти должен присутствовать в LEGIONS");
  assert.ok(JSON.stringify(ds).includes("Hero's Sleep"));
  assert.ok(JSON.stringify(ds).includes("Don't Trust Your Eyes"));
});
