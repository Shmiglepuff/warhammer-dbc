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

test("BESTIARY_ART_KEYS defines 150 unique canonical archetypes and all 150 are used in forgeCatalog()", () => {
  assert.equal(BESTIARY_ART_KEYS.length, 150);
  const unique = new Set(BESTIARY_ART_KEYS);
  assert.equal(unique.size, 150, "BESTIARY_ART_KEYS must not contain duplicates");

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

test("every Bestiary Forge catalog entry resolves to its own dedicated portrait, token, and thumb .webp (zero fallbacks)", () => {
  const catalog = forgeCatalog();
  const broken = [];
  const mismatched = [];
  const uniquePortraits = new Set();

  for (const k of BESTIARY_ART_KEYS) {
    for (const dir of ["portraits", "tokens", "thumbs"]) {
      const p = path.join(ROOT, "assets", "bestiary", dir, `${k}.webp`);
      if (!fs.existsSync(p)) broken.push(`${dir}/${k}.webp`);
    }
  }

  for (const entry of catalog) {
    const art = resolveBestiaryArt({ ...entry, img: "" });
    uniquePortraits.add(art.img);
    if (!art.img.endsWith(`/portraits/${art.key}.webp`)) mismatched.push(`img:${art.key}->${art.img}`);
    if (!art.token.endsWith(`/tokens/${art.key}.webp`)) mismatched.push(`token:${art.key}->${art.token}`);
    if (!art.thumb.endsWith(`/thumbs/${art.key}.webp`)) mismatched.push(`thumb:${art.key}->${art.thumb}`);
    for (const [kind, url] of [["portrait", art.img], ["token", art.token], ["thumb", art.thumb]]) {
      const diskPath = toDiskPath(url);
      if (!fs.existsSync(diskPath)) broken.push(`${kind}:${art.key} -> ${url}`);
    }
  }
  assert.deepEqual(broken, [], `Broken bestiary asset URLs: ${broken.slice(0, 10).join("; ")}`);
  assert.deepEqual(mismatched, [], `Fallback art detected (expected 1:1 unique file per key): ${mismatched.slice(0, 10).join("; ")}`);
  assert.equal(uniquePortraits.size, BESTIARY_ART_KEYS.length, "Expected all 150 keys to resolve to 150 unique portraits");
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
  assert.equal(
    bestiaryArtKey({ faction: "Ксенозвери и Угрозы", subfaction: "Опасная фауна", name: "Вислоухая Клёппа" }),
    "beast_kleppa"
  );
});
