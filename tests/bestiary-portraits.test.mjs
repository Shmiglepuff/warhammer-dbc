import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { forgeCatalog } from "../module/constants/bestiary-forge.mjs";
import {
  BESTIARY_ART_KEYS,
  bestiaryArtKey,
  resolveBestiaryArt
} from "../module/constants/bestiary-portraits.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function toDiskPath(foundryPath) {
  const rel = String(foundryPath || "").replace(/^systems\/warhammer-dbc\//, "");
  return path.join(ROOT, ...rel.split("/"));
}

test("BESTIARY_ART_KEYS defines 149 unique canonical archetypes and all 149 are used in forgeCatalog()", () => {
  assert.equal(BESTIARY_ART_KEYS.length, 149);
  const unique = new Set(BESTIARY_ART_KEYS);
  assert.equal(unique.size, 149, "BESTIARY_ART_KEYS must not contain duplicates");

  const catalog = forgeCatalog();
  assert.ok(catalog.length >= 3000, `Expected >= 3000 forged bestiary profiles, got ${catalog.length}`);

  const used = new Set();
  const unknown = [];
  for (const entry of catalog) {
    const key = bestiaryArtKey(entry);
    if (!unique.has(key)) unknown.push(`${entry.faction} :: ${entry.name} -> ${key}`);
    used.add(key);
  }
  assert.deepEqual(unknown, [], `Found unknown bestiary art keys: ${unknown.slice(0, 10).join("; ")}`);
  const unused = BESTIARY_ART_KEYS.filter(k => !used.has(k));
  assert.deepEqual(unused, [], `Found unused BESTIARY_ART_KEYS: ${unused.join(", ")}`);
});

test("every Bestiary Forge catalog entry resolves to existing portrait, token, and thumb .webp files on disk", () => {
  const catalog = forgeCatalog();
  const broken = [];
  const checked = new Set();

  for (const entry of catalog) {
    const art = resolveBestiaryArt({ ...entry, img: "" });
    for (const [kind, url] of [["portrait", art.img], ["token", art.token], ["thumb", art.thumb]]) {
      if (checked.has(url)) continue;
      checked.add(url);
      const diskPath = toDiskPath(url);
      if (!fs.existsSync(diskPath)) {
        broken.push(`${kind}:${art.key} -> ${url}`);
      }
    }
  }
  assert.deepEqual(broken, [], `Broken bestiary asset URLs: ${broken.slice(0, 10).join("; ")}`);
});

test("bestiaryArtKey regex routing regressions stay fixed (Lamenters, Skitarii Ranger, Fire Dragon, Exodite beasts, Drukhari Grotesque)", () => {
  assert.equal(
    bestiaryArtKey({ faction: "Космодесант", subfaction: "Плакальщики", name: "Тактический десантник (Плакальщики)" }),
    "sm_tactical"
  );
  assert.equal(
    bestiaryArtKey({ faction: "Империум", subfaction: "Адептус Механикус", name: "Скитарий-рейнджер" }),
    "imp_skitarii"
  );
  assert.equal(
    bestiaryArtKey({ faction: "Аэльдари", subfaction: "Аспектные Воины", name: "Огненный Дракон" }),
    "ael_firedragon"
  );
  assert.equal(
    bestiaryArtKey({ faction: "Аэльдари", subfaction: "Экзодиты", name: "Стегодон Экзодитов" }),
    "beast_raptor"
  );
  assert.equal(
    bestiaryArtKey({ faction: "Аэльдари", subfaction: "Экзодиты", name: "Гидра Экзодитов" }),
    "beast_dragon"
  );
  assert.equal(
    bestiaryArtKey({ faction: "Аэльдари", subfaction: "Экзодиты", name: "Древолюд" }),
    "beast_treeman"
  );
  assert.equal(
    bestiaryArtKey({ faction: "Друкхари", subfaction: "Ковены Гемункулов", name: "Гротеск" }),
    "dru_grotesque"
  );
});
