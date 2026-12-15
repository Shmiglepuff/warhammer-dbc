import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const REPO = path.resolve(import.meta.dirname, "..");

globalThis.game ??= {
  user: { isGM: true, id: "gm" },
  settings: { get: () => null },
  actors: []
};
globalThis.foundry ??= {
  utils: { getRoute: (p) => `/${String(p || "").replace(/^\/+/, "")}` }
};

const { ZONE_KINDS, ZONE_PALETTE } = await import("../module/apps/sector/state-storage.mjs");
const { TERRITORY_VARIANTS } = await import("../module/apps/sector/map-backdrop.mjs");
const { regionList, pruneRegionsIfUnused } = await import("../module/apps/sector/systems-ctx.mjs");
const { planCourse } = await import("../module/apps/sector-fleet.mjs");
const { inPoly } = await import("../module/apps/sector/geometry.mjs");
const { miniRoleSvg } = await import("../module/apps/sector/archive-index.mjs");

test("ZONE_KINDS includes territory with distinct heraldic defaults and palette", () => {
  assert.ok(ZONE_KINDS.territory, "territory zone kind must exist");
  assert.equal(ZONE_KINDS.territory.label, "Территория");
  assert.equal(ZONE_KINDS.territory.icon, "fa-flag");
  assert.match(ZONE_KINDS.territory.color, /^#[0-9a-f]{6}$/i);
  assert.ok(ZONE_PALETTE.some(p => p.hex.toLowerCase() === ZONE_KINDS.territory.color.toLowerCase()),
    "default territory color should be present in ZONE_PALETTE");
});

test("TERRITORY_VARIANTS exposes clean no-emblem default and valid on-disk emblem assets", () => {
  assert.ok(TERRITORY_VARIANTS.none, "none variant must exist");
  assert.equal(TERRITORY_VARIANTS.none.art, "");
  assert.ok(TERRITORY_VARIANTS.protectorate, "protectorate emblem variant must exist");
  for (const [key, v] of Object.entries(TERRITORY_VARIANTS)) {
    assert.ok(v.label, `variant ${key} needs label`);
    if (v.art) {
      const rel = v.art.replace(/^\/?systems\/warhammer-dbc\//, "").split("?")[0];
      const full = path.join(REPO, rel);
      assert.ok(fs.existsSync(full), `missing emblem asset for ${key}: ${rel}`);
    }
  }
});

test("planCourse does NOT treat territory zones as warp hazards", () => {
  const nodes = {
    a: { id: "a", name: "Альфа", pos: [100, 100], region: "Север" },
    b: { id: "b", name: "Бета",  pos: [500, 100], region: "Север" }
  };
  const A = {
    width: 1000,
    height: 1000,
    routes: [{ id: "r1", a: "a", b: "b", kind: "stable" }],
    zones: [
      {
        id: "z_terr",
        kind: "territory",
        name: "Протекторат Вольного Торговца",
        owner: "Династия фон Валанциус",
        color: "#d4a84f",
        poly: [[200, 20], [400, 20], [400, 220], [200, 220]]
      }
    ]
  };
  const plan = planCourse({ A, nodes, inPoly }, "a", "b", { isGM: true });
  assert.ok(plan && plan.legs.length === 1);
  assert.equal(plan.legs[0].hazards.length, 0, "territory must not add warp storm hazards to navigation");
});

test("Territory zone is wired cleanly across WebGL, 2D overlay, SVG, CSS, inspector, chrome, and archive", () => {
  const webglSrc = fs.readFileSync(path.join(REPO, "module/apps/sector/map-webgl.mjs"), "utf8");
  const ov2dSrc = fs.readFileSync(path.join(REPO, "module/apps/sector/map-overlay2d.mjs"), "utf8");
  const svgSrc = fs.readFileSync(path.join(REPO, "module/apps/sector/map-svg.mjs"), "utf8");
  const inspSrc = fs.readFileSync(path.join(REPO, "module/apps/sector/inspector.mjs"), "utf8");
  const chromeSrc = fs.readFileSync(path.join(REPO, "module/apps/sector/map-chrome.mjs"), "utf8");
  const cssSrc = fs.readFileSync(path.join(REPO, "styles/cog/cog-sector-reliquary.css"), "utf8");

  assert.match(webglSrc, /territory:\s*6/, "WebGL ZONE_KIND_ID maps territory to 6");
  assert.match(webglSrc, /if\s*\(kind == 6\)/, "WebGL shader has clean SDF branch for territory");
  assert.match(ov2dSrc, /z\.kind === "territory"/, "2D overlay renders territory borders and optional emblem");
  assert.match(svgSrc, /z\.kind === "territory"[\s\S]*territory-border/, "SVG renderer draws territory borders");
  assert.match(inspSrc, /TERRITORY_VARIANTS/, "Inspector exposes territory emblem selector");
  assert.match(inspSrc, /data-f="owner"/, "Inspector exposes territory owner/organization field");
  assert.match(chromeSrc, /lg-territory/, "Legend includes territory swatch class");
  assert.match(cssSrc, /\.sx-zone\.z-territory \.territory-border/, "Reliquary CSS styles SVG territory border");
  assert.match(cssSrc, /\.lg-zone\.lg-territory/, "Reliquary CSS styles territory legend swatch");
  assert.match(miniRoleSvg("territory"), /ar-glyph g-territory/, "Archive index renders territory flag glyph");
});

test("regionList hides deleted/stale subsectors and deduplicates whitespace; pruneRegionsIfUnused cleans settings", async () => {
  const prevSettings = globalThis.game.settings;
  let storedRegions = ["Коте", "Котел", "Котел ", "Удалённый Субсектор", "Невиданные Дали", "Чужой Сектор"];
  globalThis.game.settings = {
    get: (_ns, k) => (k === "regions" ? storedRegions : null),
    set: async (_ns, k, v) => { if (k === "regions") storedRegions = v; }
  };
  try {
    const atlasA = {
      subsectors: [
        { id: "s1", name: "Котел " },
        { id: "s2", name: "Котел" },
        { id: "s3", name: "Невиданные Дали" }
      ]
    };
    assert.deepEqual(
      regionList(atlasA, "Невиданные Дали"),
      ["Котел", "Невиданные Дали"],
      "atlas with subsectors shows only live deduplicated subsectors, not stale deleted regions"
    );
    assert.deepEqual(
      regionList(atlasA, "Ручной Регион"),
      ["Котел", "Невиданные Дали", "Ручной Регион"],
      "preserves current system region as selected fallback if set"
    );
    assert.deepEqual(
      regionList({ subsectors: [] }, ""),
      ["Коте", "Котел", "Невиданные Дали", "Удалённый Субсектор", "Чужой Сектор"],
      "atlas without subsectors falls back to trimmed deduplicated regions setting"
    );

    const env = {
      subsectors: [{ id: "s1", name: "Невиданные Дали" }],
      atlases: { other: { subsectors: [{ id: "o1", name: "Чужой Сектор" }] } }
    };
    const changed = await pruneRegionsIfUnused(["Удалённый Субсектор", "Коте", "Чужой Сектор"], env);
    assert.equal(changed, true);
    assert.deepEqual(
      storedRegions,
      ["Котел", "Невиданные Дали", "Чужой Сектор"],
      "prunes unused deleted subsectors and duplicates while preserving names still used on another atlas"
    );
  } finally {
    globalThis.game.settings = prevSettings;
  }
});
