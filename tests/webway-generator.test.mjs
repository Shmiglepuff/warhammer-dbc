// tests/webway-generator.test.mjs
// Проверка генератора Паутины, строгих канонических инвариантов Нексус-линий,
// тумана войны / анти-спойлера тупиков, терминалов разведки, маршрутизации по габариту,
// генератора особых территорий и сохранности в многосекторном атласе.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

import {
  WEBWAY_NODE_KINDS, CORRIDOR_WIDTHS, WEBWAY_ZONE_KINDS,
  SPECIAL_TERRITORY_ARCHETYPES, generateSpecialTerritoryProfile, generateNodeName
} from "../module/apps/sector/webway/webway-catalog.mjs";
import {
  blankWebway, canConnectNexusLink, normalizeWebway, computeNodeConditions,
  projectWebwayView, revealTerminalIntel, autoCollectTerminalIntel, findWebwayPath,
  duplicateWebwayNode, relaxWebwayLayout, distributeWebwayInSphere,
  VAULT_OF_THOUSAND_PATHS_NAME, isVaultOfThousandPaths
} from "../module/apps/sector/webway/webway-model.mjs";
import {
  generateWebwayNetwork, createSeededRng, scanSectorGateCandidates
} from "../module/apps/sector/webway/webway-generator.mjs";
import {
  blankAtlas, normalizeSingleAtlas
} from "../module/apps/sector/atlas-geometry.mjs";
import { purgeActorFromEnvelope } from "../module/apps/sector/atlas-transform.mjs";
import {
  WEBWAY_EDITOR_TOOLS, renderWebwayTopbar, renderWebwayRail, renderWebwayInspector,
  renderWebwayEmptyOverlay,
  renderDioramaTopbar, renderDioramaStrataRail, renderDioramaInspector
} from "../module/apps/sector/webway/webway-inspector.mjs";
import { hitTestWebway } from "../module/apps/sector/webway/webway-canvas.mjs";
import {
  COMMORRAGH_FACTIONS, COMMORRAGH_STRATA, COMMORRAGH_ARCHETYPE_META,
  COMMORRAGH_DATA, isCommorraghNode, buildDioramaForWebwayNode
} from "../module/apps/sector/webway/webway-diorama-data.mjs";
import {
  DIORAMA_VERT_STRIDE, buildArchetypeGeometry, buildHorizonSilhouetteSpireMesh,
  buildKhaidesRiverMesh, buildDioramaLinkMesh
} from "../module/apps/sector/webway/webway-diorama-meshes.mjs";
import {
  COMMORRAGH_GLB_FILES, dioramaGlbUrl, DioramaCamera
} from "../module/apps/sector/webway/webway-diorama-webgl.mjs";
import { mergeWebwayNetworks } from "../module/apps/sector/webway/webway-dialogs.mjs";
import {
  buildWebwayMonumentMeshes, webwaySphereRadius, nodeWorldY, nodeWorldScale, zoneWorldY
} from "../module/apps/sector/webway/webway-meshes-gl.mjs";
import {
  corridor3DPoint, corridorArchHeight, WEBWAY_GLB_FILES, webwayGlbUrl, resolveNodeGlbKey,
  WEBWAY_HORIZON_GLB_FILES, webwayHorizonGlbUrl, webwaySkyPanoramaUrl,
  WEBWAY_FACTION_AURA_ID, nodeFactionAuraId
} from "../module/apps/sector/webway/webway-webgl.mjs";
import { getWebwayInsetSafeZones } from "../module/apps/sector/webway/webway-insets2d.mjs";

describe("Webway Generator & Canonical Invariants", () => {
  it("generates deterministic networks from the same seed and covers all required entity types", () => {
    const a = generateWebwayNetwork({ scale: "network", seed: "calixis-ww-42" });
    const b = generateWebwayNetwork({ scale: "network", seed: "calixis-ww-42" });
    assert.deepEqual(a, b, "Same seed must generate identical Webway network");

    const kinds = new Set(a.nodes.map(n => n.kind));
    for (const k of ["webwayGate", "warpRift", "dolmenGate", "nexus", "hub", "terminal", "pocket", "city", "special", "junction", "deadEnd"]) {
      assert.ok(kinds.has(k), `Generated network must include node kind '${k}'`);
    }

    const widths = new Set(a.edges.filter(e => !e.isNexusLink).map(e => e.widthClass));
    for (const w of ["narrow", "medium", "giant"]) {
      assert.ok(widths.has(w), `Generated network must include corridor width '${w}'`);
    }

    assert.ok(a.zones.length >= 6, "Generated network must include stability/special zones");
  });

  it("strictly forbids Nexus links to Warp Rifts and Dolmen Gates", () => {
    const nex = { id: "nx", kind: "nexus" };
    const gate = { id: "g1", kind: "webwayGate" };
    const rift = { id: "r1", kind: "warpRift" };
    const dolmen = { id: "d1", kind: "dolmenGate" };
    const hub = { id: "h1", kind: "hub" };

    assert.equal(canConnectNexusLink(nex, gate), true);
    assert.equal(canConnectNexusLink(gate, nex), true);
    assert.equal(canConnectNexusLink(nex, rift), false, "Nexus MUST NOT link to Warp Rift");
    assert.equal(canConnectNexusLink(nex, dolmen), false, "Nexus MUST NOT link to Dolmen Gate");
    assert.equal(canConnectNexusLink(nex, hub), false);
    assert.equal(canConnectNexusLink(nex, nex), false);

    // normalizeWebway must drop illegal Nexus links even if injected manually
    const dirty = {
      nodes: [nex, gate, rift, dolmen],
      edges: [
        { id: "ok", a: "nx", b: "g1", isNexusLink: true },
        { id: "bad1", a: "nx", b: "r1", isNexusLink: true },
        { id: "bad2", a: "nx", b: "d1", isNexusLink: true }
      ]
    };
    const clean = normalizeWebway(dirty);
    assert.deepEqual(clean.edges.map(e => e.id), ["ok"]);

    // Generator output across multiple seeds must have 0 illegal Nexus links
    for (const seed of ["s1", "s2", "s3", "s4"]) {
      const net = generateWebwayNetwork({ scale: "labyrinth", seed });
      const byId = new Map(net.nodes.map(n => [n.id, n]));
      const nexusEdges = net.edges.filter(e => e.isNexusLink);
      assert.ok(nexusEdges.length > 0, `Seed ${seed} should create Nexus links`);
      for (const e of nexusEdges) {
        const nA = byId.get(e.a), nB = byId.get(e.b);
        assert.equal(canConnectNexusLink(nA, nB), true, `Illegal Nexus link between ${nA?.kind} and ${nB?.kind}`);
        assert.equal(e.revealed, false, "Generated Nexus links must start hidden from players");
      }
    }
  });

  it("enforces anti-spoiler fog-of-war: hides Nexus links and masks unrevealed Dead Ends", () => {
    const W = normalizeWebway({
      nodes: [
        { id: "n1", kind: "nexus", name: "Великий Нексус", revealed: true },
        { id: "g1", kind: "webwayGate", name: "Врата Зари", revealed: true },
        { id: "de", kind: "deadEnd", name: "Обрыв Каэлы", deadEnd: true, deadEndRevealed: false, revealed: true },
        { id: "sec", kind: "city", name: "Тайный Шпиль", gmOnly: true, revealed: true }
      ],
      edges: [
        { id: "eNex", a: "n1", b: "g1", isNexusLink: true, revealed: false },
        { id: "eDead", a: "g1", b: "de", widthClass: "narrow", revealed: true }
      ],
      zones: [
        { id: "zVis", kind: "breached", name: "Трещина", revealed: true },
        { id: "zGm", kind: "warpTear", name: "Секретный разлом", gmOnly: true, revealed: true }
      ]
    });

    // GM view sees everything
    const gmView = projectWebwayView(W, { isGM: true, asPlayer: false });
    assert.equal(gmView.nodes.length, 4);
    assert.equal(gmView.edges.length, 2);
    assert.equal(gmView.nodes.find(n => n.id === "de").deadEnd, true);

    // Player view (and GM "asPlayer" preview)
    for (const opts of [{ isGM: false }, { isGM: true, asPlayer: true }]) {
      const pv = projectWebwayView(W, opts);
      assert.equal(pv.nodes.some(n => n.id === "sec"), false, "gmOnly node must be hidden");
      assert.equal(pv.edges.some(e => e.id === "eNex"), false, "Hidden Nexus link must be invisible to players");
      assert.equal(pv.zones.some(z => z.id === "zGm"), false, "gmOnly zone must be hidden");

      const masked = pv.nodes.find(n => n.id === "de");
      assert.ok(masked, "Dead end at end of revealed corridor appears as unexplored branch");
      assert.equal(masked._maskedDeadEnd, true);
      assert.equal(masked.deadEnd, false);
      assert.equal(masked.name, "Неизведанный проход");
    }

    // Once GM reveals the dead end, player sees the real dead end
    W.nodes.find(n => n.id === "de").deadEndRevealed = true;
    const pvAfter = projectWebwayView(W, { isGM: false });
    const revealedDead = pvAfter.nodes.find(n => n.id === "de");
    assert.equal(revealedDead._maskedDeadEnd, false);
    assert.equal(revealedDead.deadEnd, true);
    assert.equal(revealedDead.name, "Обрыв Каэлы");
  });

  it("reveals linked corridors via Webway Terminal without spoiling unrevealed dead ends or Nexus lines", () => {
    const W = normalizeWebway({
      nodes: [
        { id: "t1", kind: "terminal", name: "Терминал", revealed: true },
        { id: "h1", kind: "hub", name: "Хаб Аэль", revealed: false },
        { id: "de", kind: "deadEnd", name: "Обрыв", deadEnd: true, deadEndRevealed: false, revealed: false },
        { id: "nx", kind: "nexus", name: "Нексус", revealed: true },
        { id: "g1", kind: "webwayGate", name: "Врата", revealed: false }
      ],
      edges: [
        { id: "e1", a: "t1", b: "h1", widthClass: "medium", revealed: false },
        { id: "e2", a: "h1", b: "de", widthClass: "narrow", revealed: false },
        { id: "e3", a: "h1", b: "g1", widthClass: "giant", revealed: false },
        { id: "eNx", a: "nx", b: "g1", isNexusLink: true, revealed: false }
      ]
    });

    const collected = autoCollectTerminalIntel(W, "t1", 2);
    assert.ok(collected.edgeIds.includes("e1"));
    assert.ok(collected.edgeIds.includes("e2"));
    assert.ok(!collected.edgeIds.includes("eNx"), "Terminal must NOT collect hidden Nexus lines");
    assert.ok(collected.nodeIds.includes("h1"));
    assert.ok(!collected.nodeIds.includes("de"), "Terminal must NOT spoil dead-end node directly");

    const term = W.nodes.find(n => n.id === "t1");
    term.intelNodeIds = collected.nodeIds;
    term.intelEdgeIds = collected.edgeIds;

    const res = revealTerminalIntel(W, "t1");
    assert.ok(res.edgesRevealed >= 2);
    assert.equal(term.intelGranted, true);

    const pv = projectWebwayView(W, { isGM: false });
    assert.ok(pv.nodes.some(n => n.id === "h1" && n.scoutedByTerminal));
    assert.ok(pv.edges.some(e => e.id === "e1" && e.scoutedByTerminal));
    assert.equal(pv.edges.some(e => e.id === "eNx"), false);
    const deadPreview = pv.nodes.find(n => n.id === "de");
    assert.equal(deadPreview?._maskedDeadEnd, true, "Dead end at terminal-revealed branch remains masked until reached");
  });

  it("computes size-constrained shortest paths (infantry / vehicle / Titan)", () => {
    const W = normalizeWebway({
      nodes: [
        { id: "a", kind: "webwayGate", x: 0, y: 0, revealed: true },
        { id: "b", kind: "hub", x: 100, y: 0, revealed: true },
        { id: "c", kind: "city", x: 200, y: 0, revealed: true },
        { id: "d", kind: "hub", x: 100, y: 180, revealed: true },
        { id: "e", kind: "hub", x: 100, y: 360, revealed: true }
      ],
      edges: [
        // Direct short narrow path: a-b-c
        { id: "ab", a: "a", b: "b", widthClass: "narrow", revealed: true },
        { id: "bc", a: "b", b: "c", widthClass: "narrow", revealed: true },
        // Medium detour: a-d-c
        { id: "ad", a: "a", b: "d", widthClass: "medium", revealed: true },
        { id: "dc", a: "d", b: "c", widthClass: "medium", revealed: true },
        // Giant detour: a-e-c (with sealed variant tested too)
        { id: "ae", a: "a", b: "e", widthClass: "giant", revealed: true },
        { id: "ec", a: "e", b: "c", widthClass: "giant", stability: "stable", revealed: true }
      ]
    });

    const pNarrow = findWebwayPath(W, "a", "c", { minWidth: "narrow", isGM: false });
    assert.deepEqual(pNarrow?.nodeIds, ["a", "b", "c"]);

    const pMed = findWebwayPath(W, "a", "c", { minWidth: "medium", isGM: false });
    assert.deepEqual(pMed?.nodeIds, ["a", "d", "c"]);

    const pGiant = findWebwayPath(W, "a", "c", { minWidth: "giant", isGM: false });
    assert.deepEqual(pGiant?.nodeIds, ["a", "e", "c"]);

    // Seal giant corridor → Titan path becomes impassable
    W.edges.find(e => e.id === "ec").stability = "sealed";
    const pGiantBlocked = findWebwayPath(W, "a", "c", { minWidth: "giant", isGM: false });
    assert.equal(pGiantBlocked, null);
  });

  it("calculates Veil shift, enemy multiplier and navigation modifiers across overlapping zones", () => {
    const W = normalizeWebway({
      nodes: [
        { id: "n1", kind: "hub", x: 500, y: 500, stability: "breached" },
        { id: "n2", kind: "dolmenGate", x: 1500, y: 500, stability: "stable" }
      ],
      zones: [
        { id: "z1", kind: "warpTear", x: 500, y: 500, rx: 220, ry: 180 },
        { id: "z2", kind: "necronNull", x: 1500, y: 500, rx: 220, ry: 180 }
      ]
    });
    const c1 = computeNodeConditions(W, W.nodes[0]);
    assert.ok(c1.veilShift >= 8, `Expected high Veil shift in breached warpTear, got ${c1.veilShift}`);
    assert.ok(c1.enemyMult >= 3.5, `Expected multiplied enemies in breached warpTear, got ${c1.enemyMult}`);
    assert.ok(c1.navMod <= -50);

    const c2 = computeNodeConditions(W, W.nodes[1]);
    assert.ok(c2.veilShift < 0, `Dolmen gate in Necron Null zone should dampen Veil, got ${c2.veilShift}`);
  });

  it("generates all 10 Special Territory archetypes (Great Libraries, Shipyards, Ports, etc.)", () => {
    const keys = SPECIAL_TERRITORY_ARCHETYPES.map(a => a.key);
    assert.ok(keys.includes("greatLibrary"));
    assert.ok(keys.includes("greatShipyard"));
    assert.ok(keys.includes("greatPort"));
    assert.equal(keys.length, 10);

    const rng = createSeededRng("special-test");
    for (const key of keys) {
      const prof = generateSpecialTerritoryProfile(key, rng);
      assert.equal(prof.archetypeKey, key);
      assert.ok(prof.name.length > 3);
      assert.ok(prof.category.length > 3);
      assert.ok(prof.halls.length >= 2);
      assert.ok(prof.mechanics.length > 10);
      assert.ok(prof.hook.length > 10);
    }
  });

  it("scans sector systems for Webway / Dolmen / WarpGate candidates and persists webway in atlas normalization", () => {
    const cands = scanSectorGateCandidates([
      { id: "s1", name: "Орбис", xenos: false, chaos: false, actor: { items: [{ id: "b1", type: "celestialBody", name: "Древние Врата Паутины", system: { bodyType: "warpGate" } }] } },
      { id: "s2", name: "Тарсус", xenos: false, chaos: false, actor: { items: [{ id: "b2", type: "celestialBody", name: "Дольмен Династии", system: { bodyType: "anomaly" } }] } }
    ]);
    assert.equal(cands.length, 2);
    assert.equal(cands.find(c => c.systemId === "s1").suggestedKind, "webwayGate");
    assert.equal(cands.find(c => c.systemId === "s2").suggestedKind, "dolmenGate");

    const atlas = blankAtlas();
    assert.equal(atlas.webway, null);
    atlas.webway = generateWebwayNetwork({ scale: "branch", seed: "persist-check" });
    const norm = normalizeSingleAtlas(atlas);
    assert.ok(norm.webway);
    assert.equal(norm.webway.nodes.length, atlas.webway.nodes.length);
    assert.notEqual(norm.webway, atlas.webway, "normalizeSingleAtlas must deep-clone webway");
  });

  it("builds valid 3D monument meshes for all 11 Webway node kinds and 3D arched corridors", () => {
    const meshes = buildWebwayMonumentMeshes();
    for (const kind of Object.keys(WEBWAY_NODE_KINDS)) {
      const m = meshes[kind];
      assert.ok(m, `Missing 3D mesh for node kind '${kind}'`);
      assert.ok(m.vertices.length > 0 && m.vertices.length % 10 === 0, `Invalid vertex stride for '${kind}'`);
      assert.ok(m.indexCount > 0 && m.indexCount % 3 === 0, `Invalid triangle index count for '${kind}'`);
      const maxV = m.vertices.length / 10;
      for (let i = 0; i < m.indices.length; i++) {
        assert.ok(m.indices[i] < maxV, `Index out of range in mesh '${kind}'`);
      }
      assert.ok(Number.isFinite(nodeWorldY({ id: kind, kind })));
      assert.ok(nodeWorldScale({ id: kind, kind }) > 0);
    }

    const nA = { id: "a", kind: "nexus", x: 1200, y: 750 };
    const nB = { id: "b", kind: "webwayGate", x: 1700, y: 750 };
    const archH = corridorArchHeight({ isNexusLink: true, widthClass: "giant" }, 500);
    assert.ok(archH >= 85, "Nexus link 3D arch should soar high above labyrinth");
    const mid = corridor3DPoint(nA, nB, 20, archH, 0.5, 2400, 1500);
    assert.ok(mid[1] > Math.min(nodeWorldY(nA), nodeWorldY(nB)), "Midpoint of 3D corridor should arch upward");
  });

  it("ships valid Meshy & Blender PBR Hero & LOD .glb assets for all 19 Webway 3D forms", () => {
    const entries = Object.entries(WEBWAY_GLB_FILES);
    assert.equal(entries.length, 19, "Expected 19 bespoke Webway 3D GLB models (16 Meshy + 3 Blender)");
    const baseDir = path.join(REPO_ROOT, "assets", "sector", "models", "webway");
    for (const [kind, file] of entries) {
      assert.ok(webwayGlbUrl(kind, { lod: false }).endsWith(`/webway/${file}`));
      assert.ok(webwayGlbUrl(kind, { lod: true }).endsWith(`/webway/lod/${file}`));
      for (const [label, fullPath] of [
        ["hero", path.join(baseDir, file)],
        ["lod", path.join(baseDir, "lod", file)]
      ]) {
        assert.ok(fs.existsSync(fullPath), `Missing Webway ${label} GLB for '${kind}': ${fullPath}`);
        const stat = fs.statSync(fullPath);
        assert.ok(stat.size >= 16 * 1024, `Webway ${label} GLB '${file}' unexpectedly tiny (${stat.size}B)`);
        const fd = fs.openSync(fullPath, "r");
        try {
          const hdr = Buffer.alloc(12);
          fs.readSync(fd, hdr, 0, 12, 0);
          assert.equal(hdr.readUInt32LE(0), 0x46546c67, `Invalid glTF magic bytes in ${label} '${file}'`);
          assert.equal(hdr.readUInt32LE(4), 2, `Expected glTF 2.0 in ${label} '${file}'`);
        } finally {
          fs.closeSync(fd);
        }
      }
    }

    // Multi-tier 3D elevation & faction GLB routing + strict anti-spoiler protection
    const yNex = nodeWorldY({ id: "nx1", kind: "nexus" });
    const yDru = nodeWorldY({ id: "c1", kind: "city", owner: "drukhari" });
    const yRift = nodeWorldY({ id: "r1", kind: "warpRift" });
    assert.ok(yNex >= 145, `Nexus must tower high in Upper Aether, got ${yNex}`);
    assert.ok(yDru <= -125, `Drukhari city must sink deep into dark sub-realm, got ${yDru}`);
    assert.ok(yRift <= -115, `Warp Rift must pierce from below, got ${yRift}`);
    assert.ok(yNex - Math.min(yDru, yRift) >= 260, "Webway must have true multi-tier 3D vertical depth >= 260u");

    const yMasked = nodeWorldY({ id: "c1", kind: "city", owner: "drukhari", _maskedDeadEnd: true });
    assert.ok(yMasked >= -45 && yMasked <= 65, "Masked dead-end must stay in neutral mid-tier and never leak faction depth");

    const zY = zoneWorldY({ x: 500, y: 500, rx: 200, ry: 200, kind: "warpTear" }, [
      { id: "c1", kind: "city", owner: "drukhari", x: 520, y: 510 }
    ]);
    assert.ok(zY <= -120, `3D volumetric zone elevation should track enclosed nodes, got ${zY}`);

    assert.equal(resolveNodeGlbKey({ kind: "junction" }), "junction");
    assert.equal(resolveNodeGlbKey({ kind: "city", owner: "drukhari" }), "drukhariSpire");
    assert.equal(resolveNodeGlbKey({ kind: "hub", owner: "daemons" }), "daemonBastion");
    assert.equal(resolveNodeGlbKey({ kind: "special", owner: "necrons" }), "necronPylon");
    assert.equal(resolveNodeGlbKey({ kind: "city", owner: "drukhari", _maskedDeadEnd: true }), "", "Masked node must never leak faction GLB");
  });

  it("scrubs all GM spoilers from projected player views and inspector HTML (zones, fog ends, gmNotes, hooks)", () => {
    const W = normalizeWebway({
      nodes: [
        {
          id: "g1", kind: "webwayGate", name: "Врата Зари", x: 400, y: 400, revealed: true,
          notes: "Видимое описание", gmNotes: "СЕКРЕТ_ГМ_ЗАСАДА",
          special: { archetypeKey: "greatLibrary", category: "Великая Библиотека", icon: "fa-book", color: "#a86814", halls: ["Зал"], mechanics: "Бонус", hook: "СЕКРЕТНАЯ_ЗАЦЕПКА" }
        },
        {
          id: "cHidden", kind: "city", name: "ТАЙНАЯ_КОМОРРА", x: 700, y: 400, revealed: false,
          owner: "drukhari", notes: "СЕКРЕТ_ГОРОДА", gmNotes: "СЕКРЕТ_ГМ_ГОРОДА", linkedSystemId: "sys_secret"
        },
        {
          id: "de1", kind: "deadEnd", name: "ОБРЫВ_СМЕРТИ", x: 400, y: 700, revealed: true, deadEnd: true, deadEndRevealed: false,
          notes: "СЕКРЕТ_ТУПИКА", gmNotes: "СЕКРЕТ_ГМ_ТУПИКА", owner: "daemons"
        }
      ],
      edges: [
        { id: "eCity", a: "g1", b: "cHidden", widthClass: "giant", revealed: true },
        { id: "eDead", a: "g1", b: "de1", widthClass: "narrow", revealed: true }
      ],
      zones: [
        { id: "zGm", kind: "warpTear", name: "СЕКРЕТНЫЙ_РАЗЛОМ_ГМ", x: 400, y: 400, rx: 220, ry: 220, revealed: true, gmOnly: true },
        { id: "zFog", kind: "breached", name: "СКРЫТАЯ_ТРЕЩИНА", x: 400, y: 400, rx: 220, ry: 220, revealed: false, gmOnly: false }
      ]
    });

    const pv = projectWebwayView(W, { isGM: false, asPlayer: false });
    const g1 = pv.nodes.find(n => n.id === "g1");
    assert.equal(g1.gmNotes, "", "gmNotes must be scrubbed in player projection");
    assert.equal(g1.special.hook, "", "special.hook must be scrubbed in player projection");

    const fogCity = pv.nodes.find(n => n.id === "cHidden");
    assert.equal(fogCity._maskedDeadEnd, true);
    assert.equal(fogCity.name, "Неизведанный проход");
    assert.equal(fogCity.notes, "");
    assert.equal(fogCity.owner, "");
    assert.equal(fogCity.linkedSystemId, "");

    const maskedDe = pv.nodes.find(n => n.id === "de1");
    assert.equal(maskedDe.notes, "");
    assert.equal(maskedDe.gmNotes, "");
    assert.equal(maskedDe.owner, "");

    // Инспектор игрока не должен показывать имена скрытых зон или неразведанного города на другом конце коридора!
    globalThis.game = { user: { isGM: false }, actors: { get: () => null, filter: () => [] } };
    const nodeHtml = renderWebwayInspector({ W, view: pv, sel: { kind: "node", id: "g1" }, isGM: false, asPlayer: false, ctx: {} });
    assert.ok(!nodeHtml.includes("СЕКРЕТНЫЙ_РАЗЛОМ_ГМ"), "GM-only zone name leaked into player node inspector");
    assert.ok(!nodeHtml.includes("СКРЫТАЯ_ТРЕЩИНА"), "Unrevealed zone name leaked into player node inspector");
    assert.ok(!nodeHtml.includes("ТАЙНАЯ_КОМОРРА"), "Unrevealed city name leaked via adjacent corridors");
    assert.ok(!nodeHtml.includes("СЕКРЕТ_ГМ_ЗАСАДА"), "gmNotes leaked into player node inspector");

    const edgeHtml = renderWebwayInspector({ W, view: pv, sel: { kind: "edge", id: "eCity" }, isGM: false, asPlayer: false, ctx: {} });
    assert.ok(!edgeHtml.includes("ТАЙНАЯ_КОМОРРА"), "Unrevealed city name leaked into player edge inspector");
    assert.ok(edgeHtml.includes("Неизведанный проход"), "Edge inspector should mask unrevealed endpoint");
    assert.ok(edgeHtml.includes("ww-cutaway-svg") && edgeHtml.includes("ww-cutaway-box"), "Edge inspector should render wraithbone tunnel cutaway SVG");

    const insetZones = getWebwayInsetSafeZones(1280, 720);
    assert.equal(insetZones.length, 2, "Desktop viewport should reserve 2 holographic inset safe zones");
    assert.ok(insetZones[0].x2 > insetZones[0].x1 && insetZones[1].x2 > insetZones[1].x1);
    assert.equal(getWebwayInsetSafeZones(600, 400).length, 0, "Compact viewport should hide floating inset medallions");
  });

  it("remaps colliding IDs in mergeWebwayNetworks, clears stale isDeadEnd, routes dolmen/rift candidates, and purges deleted starSystem refs", () => {
    // 1. Merge with identical seed must remap colliding IDs while strictly keeping at most 1 'Свод Тысячи Троп'
    const netA = generateWebwayNetwork({ scale: "branch", seed: "merge-dup-1" });
    const netB = generateWebwayNetwork({ scale: "branch", seed: "merge-dup-1" });
    const merged = normalizeWebway(mergeWebwayNetworks(netA, netB));
    const bothHaveVault = netA.nodes.some(isVaultOfThousandPaths) && netB.nodes.some(isVaultOfThousandPaths);
    assert.equal(merged.nodes.length, netA.nodes.length + netB.nodes.length - (bothHaveVault ? 1 : 0));
    assert.ok(merged.nodes.filter(isVaultOfThousandPaths).length <= 1, "Merged identical seeds must keep at most 1 Vault");
    assert.equal(merged.edges.length, netA.edges.length + netB.edges.length);
    assert.equal(merged.zones.length, netA.zones.length + netB.zones.length);

    // 2. Changing deadEnd node back to hub clears edge.isDeadEnd on normalization
    const fixed = normalizeWebway({
      nodes: [
        { id: "a", kind: "hub", deadEnd: false },
        { id: "b", kind: "hub", deadEnd: false }
      ],
      edges: [{ id: "e1", a: "a", b: "b", isDeadEnd: true }]
    });
    assert.equal(fixed.edges[0].isDeadEnd, false, "Stale isDeadEnd flag should clear when neither endpoint is deadEnd");

    // 3. Sector gate candidates route dolmenGate -> dolmenGate and warpRift -> warpRift
    const routed = generateWebwayNetwork({
      scale: "branch",
      seed: "route-kinds-7",
      sectorGates: [
        { systemId: "sys_nec", systemName: "Гробница Тарса", bodyId: "b1", bodyName: "Дольмен", suggestedKind: "dolmenGate" },
        { systemId: "sys_chs", systemName: "Око Бури", bodyId: "b2", bodyName: "Брешь", suggestedKind: "warpRift" },
        { systemId: "sys_eld", systemName: "Мир-Корабль", bodyId: "b3", bodyName: "Врата", suggestedKind: "webwayGate" }
      ]
    });
    assert.equal(routed.nodes.find(n => n.linkedSystemId === "sys_nec")?.kind, "dolmenGate");
    assert.equal(routed.nodes.find(n => n.linkedSystemId === "sys_chs")?.kind, "warpRift");
    assert.equal(routed.nodes.find(n => n.linkedSystemId === "sys_eld")?.kind, "webwayGate");

    // 4. Deleting a starSystem actor purges linkedSystemId & pocketSystemId in webway.nodes
    const env = {
      ...blankAtlas(),
      pos: { sys_del: [500, 500] },
      webway: normalizeWebway({
        nodes: [
          { id: "g1", kind: "webwayGate", linkedSystemId: "sys_del", linkedBodyId: "b9" },
          { id: "p1", kind: "pocket", pocketSystemId: "sys_del" },
          { id: "g2", kind: "webwayGate", linkedSystemId: "sys_keep" }
        ]
      })
    };
    const purged = purgeActorFromEnvelope(env, "sys_del", "starSystem");
    assert.equal(purged.changed, true);
    assert.equal(purged.raw.webway.nodes.find(n => n.id === "g1").linkedSystemId, "");
    assert.equal(purged.raw.webway.nodes.find(n => n.id === "g1").linkedBodyId, "");
    assert.equal(purged.raw.webway.nodes.find(n => n.id === "p1").pocketSystemId, "");
    assert.equal(purged.raw.webway.nodes.find(n => n.id === "g2").linkedSystemId, "sys_keep");
  });

  it("supports Webway Editor Studio helpers (duplicate, relaxLayout), collapsible panels, search/filter, and Wraithbone UI textures", () => {
    // 1. duplicateWebwayNode creates unique node offset from source and clears external actor/intel links
    const W = normalizeWebway({
      nodes: [
        {
          id: "n_orig", kind: "webwayGate", name: "Врата Зари", x: 1000, y: 700,
          linkedSystemId: "sys_1", pocketSystemId: "sys_2", intelNodeIds: ["x"], intelGranted: true
        },
        { id: "n_close", kind: "hub", name: "Тесный Хаб", x: 1012, y: 705 }
      ]
    });
    const copy = duplicateWebwayNode(W, "n_orig");
    assert.ok(copy);
    assert.notEqual(copy.id, "n_orig");
    assert.ok(copy.name.includes("копия"));
    assert.equal(copy.linkedSystemId, "");
    assert.equal(copy.pocketSystemId, "");
    assert.equal(copy.intelGranted, false);
    assert.equal(W.nodes.length, 3);

    // 2. relaxWebwayLayout pushes tightly clustered nodes apart while keeping all nodes in bounds
    const beforeD = Math.hypot(W.nodes[0].x - W.nodes[1].x, W.nodes[0].y - W.nodes[1].y);
    const moved = relaxWebwayLayout(W, { iterations: 20, minDist: 180 });
    assert.ok(moved > 0, "relaxWebwayLayout should report moved nodes");
    const afterD = Math.hypot(W.nodes[0].x - W.nodes[1].x, W.nodes[0].y - W.nodes[1].y);
    assert.ok(afterD > beforeD + 40, `Expected nodes to separate (before=${beforeD.toFixed(1)}, after=${afterD.toFixed(1)})`);
    for (const n of W.nodes) {
      assert.ok(n.x >= 70 && n.x <= W.width - 70 && n.y >= 70 && n.y <= W.height - 70);
    }

    // 3. Editor Studio rail renders all 7 tools with hotkeys and collapses cleanly
    assert.equal(WEBWAY_EDITOR_TOOLS.length, 7);
    const uiState = {
      tool: "corridor", editMode: true, inspCollapsed: false, asPlayer: false,
      stability: "stable", corridorWidth: "medium", corridorBend: 24, corridorChain: true,
      searchQuery: "Хаб", overviewFilter: "hubs", sel: null
    };
    const view = projectWebwayView(W, { isGM: true, asPlayer: false });
    const topHtml = renderWebwayTopbar({ W, view, isGM: true, uiState, undoLen: 1, redoLen: 0 });
    assert.ok(topHtml.includes('data-wwact="toggle-edit-mode"'));
    const railOpen = renderWebwayRail({ W, isGM: true, uiState, undoLen: 1, redoLen: 0 });
    for (const t of WEBWAY_EDITOR_TOOLS) {
      assert.ok(railOpen.includes(`data-wwtool="${t.key}"`), `Missing tool '${t.key}' in Editor rail`);
    }
    assert.ok(railOpen.includes('data-wwact="relax-layout"'));
    const railCollapsed = renderWebwayRail({ W, isGM: true, uiState: { ...uiState, editMode: false } });
    assert.ok(railCollapsed.includes("is-collapsed") && railCollapsed.includes("РЕДАКТОР"));

    // 4. Right Dossier overview search/filter + collapsible tab
    const inspFiltered = renderWebwayInspector({ W, view, sel: null, isGM: true, asPlayer: false, ctx: {}, uiState });
    assert.ok(inspFiltered.includes("Тесный Хаб"));
    assert.ok(!inspFiltered.includes("Врата Зари"), "Overview search/filter should exclude non-matching gate");
    const inspCollapsed = renderWebwayInspector({ W, view, sel: null, isGM: true, asPlayer: false, ctx: {}, uiState: { ...uiState, inspCollapsed: true } });
    assert.ok(inspCollapsed.includes("ДОСЬЕ") && inspCollapsed.includes('data-wwact="toggle-insp-collapse"'));

    // 5. Bespoke Wraithbone & Aeldari reliquary WebP UI textures + 360° sky panorama exist and are valid RIFF/WEBP
    for (const texFile of ["ww-panel-bg.webp", "ww-card-frame.webp", "ww-sky-panorama.webp"]) {
      const fullPath = path.join(REPO_ROOT, "assets", "sector", "webway", texFile);
      assert.ok(fs.existsSync(fullPath), `Missing Webway UI/sky texture: ${fullPath}`);
      const hdr = Buffer.alloc(12);
      const fd = fs.openSync(fullPath, "r");
      try { fs.readSync(fd, hdr, 0, 12, 0); } finally { fs.closeSync(fd); }
      assert.equal(hdr.toString("ascii", 0, 4), "RIFF", `Invalid RIFF header in ${texFile}`);
      assert.equal(hdr.toString("ascii", 8, 12), "WEBP", `Invalid WEBP signature in ${texFile}`);
    }
    assert.ok(webwaySkyPanoramaUrl().endsWith("/ww-sky-panorama.webp"));

    // 6. All 3 Meshy 7 Aeldari 3D Horizon Architecture GLBs (hero + LOD) are valid glTF 2.0 assets
    const hEntries = Object.entries(WEBWAY_HORIZON_GLB_FILES);
    assert.equal(hEntries.length, 3, "Expected 3 Meshy 3D horizon architecture GLBs");
    const wwModelDir = path.join(REPO_ROOT, "assets", "sector", "models", "webway");
    for (const [kind, file] of hEntries) {
      assert.ok(webwayHorizonGlbUrl(kind, { lod: false }).endsWith(`/webway/${file}`));
      assert.ok(webwayHorizonGlbUrl(kind, { lod: true }).endsWith(`/webway/lod/${file}`));
      for (const fullPath of [path.join(wwModelDir, file), path.join(wwModelDir, "lod", file)]) {
        assert.ok(fs.existsSync(fullPath), `Missing Webway horizon GLB: ${fullPath}`);
        const hdr = Buffer.alloc(12);
        const fd = fs.openSync(fullPath, "r");
        try { fs.readSync(fd, hdr, 0, 12, 0); } finally { fs.closeSync(fd); }
        assert.equal(hdr.readUInt32LE(0), 0x46546c67, `Invalid glTF magic in ${file}`);
        assert.equal(hdr.readUInt32LE(4), 2, `Expected glTF 2.0 in ${file}`);
      }
    }

    // 7. Faction domain aura mapping strictly respects anti-spoiler _maskedDeadEnd
    assert.equal(nodeFactionAuraId({ kind: "city", owner: "drukhari" }), WEBWAY_FACTION_AURA_ID.drukhari);
    assert.equal(nodeFactionAuraId({ kind: "special", owner: "harlequins" }), WEBWAY_FACTION_AURA_ID.harlequins);
    assert.equal(nodeFactionAuraId({ kind: "dolmenGate", owner: "" }), WEBWAY_FACTION_AURA_ID.necrons);
    assert.equal(nodeFactionAuraId({ kind: "warpRift", owner: "" }), WEBWAY_FACTION_AURA_ID.daemons);
    assert.equal(nodeFactionAuraId({ kind: "city", owner: "drukhari", _maskedDeadEnd: true }), 0, "Masked node must never leak faction aura");

    // 8. Full 3D spherical distribution: generated & redistributed networks span both poles strictly inside sphereR
    const sphNet = generateWebwayNetwork({ scale: "region", seed: "sphere-3d-check" });
    const sphR = webwaySphereRadius(sphNet);
    const ys = sphNet.nodes.map(n => nodeWorldY(n, sphNet));
    assert.ok(Math.max(...ys) > sphR * 0.35, `Upper hemisphere should be populated (maxY=${Math.max(...ys)})`);
    assert.ok(Math.min(...ys) < -sphR * 0.35, `Lower hemisphere should be populated (minY=${Math.min(...ys)})`);
    for (const n of sphNet.nodes) {
      const r3 = Math.hypot(n.x - sphNet.width * 0.5, nodeWorldY(n, sphNet), n.y - sphNet.height * 0.5);
      assert.ok(r3 <= sphR * 0.96, `Node '${n.name}' escaped outer holographic sphere (r3=${r3} > ${sphR})`);
    }
    const flatLegacy = normalizeWebway({
      width: 2400, height: 1500,
      nodes: Array.from({ length: 14 }, (_, i) => ({ id: `f${i}`, kind: i === 0 ? "nexus" : "hub", x: 600 + i * 80, y: 750 }))
    });
    const movedSph = distributeWebwayInSphere(flatLegacy);
    assert.equal(movedSph, 14);
    const ysAfter = flatLegacy.nodes.map(n => nodeWorldY(n, flatLegacy));
    assert.ok(Math.max(...ysAfter) - Math.min(...ysAfter) >= 850, "distributeWebwayInSphere should populate full 3D globe height");
  });

  it("validates Level 2 3D Diorama (Commorragh 34 nodes/6 strata/36 links, 26 archetypes, node generator, 11 crisp 2K GLBs, and XSS-safe HUD)", () => {
    // 1. Canonical Commorragh dataset invariants
    assert.equal(COMMORRAGH_STRATA.length, 6, "Commorragh must define 6 vertical strata");
    assert.equal(COMMORRAGH_DATA.nodes.length, 34, "Commorragh must include all 34 canonical locations");
    assert.equal(COMMORRAGH_DATA.links.length, 36, "Commorragh must include all 36 bridges and routes");
    const nodeIds = new Set(COMMORRAGH_DATA.nodes.map(n => n.id));
    assert.equal(nodeIds.size, 34, "All Commorragh node IDs must be unique");
    const strataIds = new Set(COMMORRAGH_STRATA.map(s => s.id));
    for (const n of COMMORRAGH_DATA.nodes) {
      assert.ok(strataIds.has(n.stratum), `Unknown stratum '${n.stratum}' on '${n.id}'`);
      assert.ok(COMMORRAGH_FACTIONS[n.factionId], `Unknown faction '${n.factionId}' on '${n.id}'`);
      assert.ok(COMMORRAGH_ARCHETYPE_META[n.archetype], `Unknown archetype '${n.archetype}' on '${n.id}'`);
    }
    for (const l of COMMORRAGH_DATA.links) {
      assert.ok(nodeIds.has(l.fromId), `Broken link fromId '${l.fromId}'`);
      assert.ok(nodeIds.has(l.toId), `Broken link toId '${l.toId}'`);
    }

    // 2. All 26 procedural diorama archetypes + skyline + river + links produce valid indexed buffers
    const archKeys = Object.keys(COMMORRAGH_ARCHETYPE_META);
    assert.equal(archKeys.length, 26, "Expected 26 diorama architectural archetypes");
    for (const key of archKeys) {
      const built = buildArchetypeGeometry(key, "#25f4c8");
      const m = built.staticMesh;
      assert.ok(m.vertices.length > 0 && m.vertices.length % DIORAMA_VERT_STRIDE === 0, `Invalid vertex stride for '${key}'`);
      assert.ok(m.indices.length > 0 && m.indices.length % 3 === 0, `Invalid index count for '${key}'`);
      const maxV = m.vertices.length / DIORAMA_VERT_STRIDE;
      for (let i = 0; i < m.indices.length; i++) {
        assert.ok(m.indices[i] < maxV, `Index out of range in diorama archetype '${key}'`);
      }
    }
    assert.ok(buildHorizonSilhouetteSpireMesh().indices.length > 0);
    assert.ok(buildKhaidesRiverMesh().indices.length > 0);
    const sampleLink = buildDioramaLinkMesh(
      COMMORRAGH_DATA.links[0],
      COMMORRAGH_DATA.nodes.find(n => n.id === COMMORRAGH_DATA.links[0].fromId),
      COMMORRAGH_DATA.nodes.find(n => n.id === COMMORRAGH_DATA.links[0].toId)
    );
    assert.ok(sampleLink.mesh.indices.length > 0);

    // 3. Thematic Level 2 diorama builder for Commorragh & every Webway node archetype
    assert.equal(isCommorraghNode({ name: "Закатный Порт Комморры", kind: "city" }), true);
    assert.equal(buildDioramaForWebwayNode({ id: "c_cm", name: "Комморраг", kind: "city" }).id, "commorragh");
    for (const sample of [
      { id: "n_rift", name: "Багровая Брешь", kind: "warpRift", stability: "breached" },
      { id: "n_dol",  name: "Дольмен Саркофага", kind: "dolmenGate", owner: "necrons" },
      { id: "n_dru",  name: "Шпиль Кабала", kind: "city", owner: "drukhari" },
      { id: "n_lib",  name: "Черная Библиотека", kind: "special", owner: "harlequins" },
      { id: "n_gate", name: "Врата Зари", kind: "webwayGate", owner: "aeldari" }
    ]) {
      const dio = buildDioramaForWebwayNode(sample);
      assert.ok(dio.nodes.length >= 5, `Node diorama for '${sample.id}' should have >=5 structures`);
      assert.ok(dio.links.length >= 4, `Node diorama for '${sample.id}' should have >=4 links`);
    }
    const aelDio = buildDioramaForWebwayNode({ id: "ael-nx", name: "Собор", kind: "nexus", owner: "aeldari" });
    assert.ok(aelDio.nodes.some(n => n.glbFile === "webway-nexus.glb"), "Aeldari Nexus diorama must use Wraithbone Nexus GLB");
    assert.ok(aelDio.nodes.some(n => n.glbFile === "webway-horizon-citadel.glb"), "Aeldari diorama must use Wraithbone Citadel GLB");
    const necDio = buildDioramaForWebwayNode({ id: "nec-dg", name: "Дольмен", kind: "dolmenGate", owner: "necrons" });
    assert.ok(necDio.nodes.some(n => n.glbFile === "webway-dolmen-gate.glb"), "Necron diorama must use Dolmen Gate GLB");

    // 4. All 11 Meshy 7.1 + Blender 5.3 2K Commorragh Hero + LOD GLBs are valid glTF 2.0 files
    const cEntries = Object.entries(COMMORRAGH_GLB_FILES);
    assert.equal(cEntries.length, 11, "Expected 11 bespoke 2K Commorragh Hero GLB models");
    const wwModelDir = path.join(REPO_ROOT, "assets", "sector", "models", "webway");
    for (const [key, file] of cEntries) {
      assert.ok(dioramaGlbUrl(file, { lod: false }).endsWith(`/webway/${file}`));
      assert.ok(dioramaGlbUrl(file, { lod: true }).endsWith(`/webway/lod/${file}`));
      for (const [label, fullPath] of [
        ["hero", path.join(wwModelDir, file)],
        ["lod", path.join(wwModelDir, "lod", file)]
      ]) {
        assert.ok(fs.existsSync(fullPath), `Missing Commorragh ${label} GLB for '${key}': ${fullPath}`);
        const stat = fs.statSync(fullPath);
        assert.ok(stat.size >= 40 * 1024, `Commorragh ${label} GLB '${file}' unexpectedly tiny (${stat.size}B)`);
        const hdr = Buffer.alloc(12);
        const fd = fs.openSync(fullPath, "r");
        try { fs.readSync(fd, hdr, 0, 12, 0); } finally { fs.closeSync(fd); }
        assert.equal(hdr.readUInt32LE(0), 0x46546c67, `Invalid glTF magic in ${label} '${file}'`);
        assert.equal(hdr.readUInt32LE(4), 2, `Expected glTF 2.0 in ${label} '${file}'`);
      }
    }

    // 5. Diorama camera projection & XSS-safe HUD renderers
    const cam = new DioramaCamera();
    cam.resize(1280, 720);
    const pr = cam.projectWorld(0, 13, 0);
    assert.equal(pr.visible, true, "Center of Commorragh should project inside viewport");
    const xssData = {
      ...COMMORRAGH_DATA,
      title: '<script>alert("x")</script>',
      nodes: [{ ...COMMORRAGH_DATA.nodes[5], name: '<img src=x onerror=alert(1)>' }]
    };
    const topH = renderDioramaTopbar({ data: xssData, uiState: { dioramaDysjunction: true } });
    assert.ok(!topH.includes("<script>"), "Diorama topbar must escape HTML");
    assert.ok(topH.includes('data-wwact="exit-diorama"') && topH.includes('data-wwact="diorama-dysjunction"'));
    const railH = renderDioramaStrataRail({ visibleStrata: new Set(["high", "mid"]) });
    assert.ok(railH.includes('data-wwact="diorama-toggle-stratum"'));
    const inspH = renderDioramaInspector({ data: xssData, selectedId: xssData.nodes[0].id, uiState: {} });
    assert.ok(!inspH.includes("<img src=x"), "Diorama inspector must escape HTML");
    assert.ok(inspH.includes("Верховный Владыка Асдрубаэль Вект"));
  });

  it("enforces strictly singleton 'Свод Тысячи Троп' across normalize, merge, generator existingNames, duplicate, and catalog", () => {
    // 1. normalizeWebway collapses duplicate 'Свод Тысячи Троп' nodes and remaps edges & terminal intel to the single primary Vault
    const dirty = {
      nodes: [
        { id: "v1", kind: "nexus", name: VAULT_OF_THOUSAND_PATHS_NAME, x: 900, y: 700, revealed: true },
        { id: "v2", kind: "nexus", name: "  свод тысячи троп ", x: 1400, y: 700, revealed: true },
        { id: "g1", kind: "webwayGate", name: "Врата Зари", x: 1100, y: 500, revealed: true },
        { id: "g2", kind: "webwayGate", name: "Врата Заката", x: 1500, y: 500, revealed: true },
        { id: "t1", kind: "terminal", name: "Терминал", x: 1200, y: 900, intelNodeIds: ["v2", "g2"] }
      ],
      edges: [
        { id: "e1", a: "v1", b: "g1", isNexusLink: true },
        { id: "e2", a: "v2", b: "g2", isNexusLink: true },
        { id: "eDup", a: "v2", b: "g1", isNexusLink: true },
        { id: "eSelf", a: "v1", b: "v2", isNexusLink: false }
      ]
    };
    const clean = normalizeWebway(dirty);
    const vaults = clean.nodes.filter(n => isVaultOfThousandPaths(n));
    assert.equal(vaults.length, 1, "normalizeWebway must keep strictly 1 Vault of a Thousand Paths");
    assert.equal(vaults[0].id, "v1");
    assert.ok(clean.edges.some(e => e.a === "v1" && e.b === "g2"), "Edges from duplicate Vault must remap to primary Vault");
    assert.equal(clean.edges.filter(e => (e.a === "v1" && e.b === "g1") || (e.a === "g1" && e.b === "v1")).length, 1, "Duplicate edge after Vault merge must collapse");
    assert.equal(clean.edges.some(e => e.a === e.b), false, "Self-loop created by merging two Vaults must be dropped");
    const term = clean.nodes.find(n => n.id === "t1");
    assert.ok(term.intelNodeIds.includes("v1") && !term.intelNodeIds.includes("v2"), "Terminal intelNodeIds must remap to primary Vault");

    // 2. mergeWebwayNetworks preserves singleton Vault even when appending a network that also contains one
    const base = normalizeWebway({
      nodes: [
        { id: "bv", kind: "nexus", name: VAULT_OF_THOUSAND_PATHS_NAME, x: 800, y: 700 },
        { id: "bg", kind: "webwayGate", name: "Врата Альфа", x: 600, y: 700 }
      ],
      edges: [{ id: "be1", a: "bv", b: "bg", isNexusLink: true }]
    });
    const incoming = normalizeWebway({
      nodes: [
        { id: "iv", kind: "nexus", name: VAULT_OF_THOUSAND_PATHS_NAME, x: 1400, y: 700 },
        { id: "ig", kind: "webwayGate", name: "Врата Омега", x: 1600, y: 700 }
      ],
      edges: [{ id: "ie1", a: "iv", b: "ig", isNexusLink: true }]
    });
    const merged = normalizeWebway(mergeWebwayNetworks(base, incoming));
    assert.equal(merged.nodes.filter(n => isVaultOfThousandPaths(n)).length, 1, "Merged network must have strictly 1 Vault");
    assert.equal(merged.nodes.length, 3, "Incoming duplicate Vault must collapse into base Vault");
    const omega = merged.nodes.find(n => n.name === "Врата Омега");
    assert.ok(omega);
    assert.ok(merged.edges.some(e => (e.a === "bv" && e.b === omega.id) || (e.b === "bv" && e.a === omega.id)), "Incoming Vault links must attach to existing base Vault");

    // 3. generateWebwayNetwork with existingNames containing Vault never generates a second Vault
    for (const seed of ["v-seed-1", "v-seed-2", "v-seed-3", "v-seed-4", "v-seed-5", "v-seed-6"]) {
      const addNet = generateWebwayNetwork({
        scale: "labyrinth",
        seed,
        existingNames: [VAULT_OF_THOUSAND_PATHS_NAME]
      });
      assert.equal(
        addNet.nodes.filter(n => isVaultOfThousandPaths(n)).length,
        0,
        `Appended generation (seed=${seed}) must NOT create a second '${VAULT_OF_THOUSAND_PATHS_NAME}'`
      );
    }

    // 4. duplicateWebwayNode on Vault must generate a distinct Nexus name (not a second Vault)
    const dupW = normalizeWebway({
      nodes: [{ id: "v0", kind: "nexus", name: VAULT_OF_THOUSAND_PATHS_NAME, x: 1000, y: 700 }]
    });
    const dupCopy = duplicateWebwayNode(dupW, "v0");
    assert.ok(dupCopy);
    assert.equal(isVaultOfThousandPaths(dupCopy), false, "Duplicated Vault must receive a distinct Nexus name");
    assert.equal(dupW.nodes.filter(n => isVaultOfThousandPaths(n)).length, 1);

    // 5. generateNodeName matches existing names case-insensitively
    const used = new Set(["свод тысячи троп"]);
    const rng = createSeededRng("ci-vault-check");
    for (let i = 0; i < 15; i++) {
      const nm = generateNodeName("nexus", rng, used);
      assert.equal(isVaultOfThousandPaths(nm), false, "Case-insensitive used set must block Vault duplicate");
    }
  });

  it("renders redesigned Webway Editor UX helpers (empty overlay, tool leads, quick actions) and filters 2D hit-tests by layers", () => {
    const W = normalizeWebway({
      nodes: [
        { id: "a", kind: "webwayGate", name: "Врата А", x: 500, y: 500, revealed: true },
        { id: "b", kind: "hub", name: "Хаб Б", x: 900, y: 500, revealed: true }
      ],
      edges: [
        { id: "e_art", a: "a", b: "b", widthClass: "giant", stability: "stable", revealed: true, bend: 0 }
      ]
    });

    // Empty starter overlay appears only for GM in select mode
    const emptyGm = renderWebwayEmptyOverlay({ isGM: true, asPlayer: false, tool: "select" });
    assert.ok(emptyGm.includes("ww-empty-card") && emptyGm.includes('data-wwact="open-generator"') && emptyGm.includes('data-wwact="quick-place-node"'));
    assert.equal(renderWebwayEmptyOverlay({ isGM: false, asPlayer: false, tool: "select" }), "");
    assert.equal(renderWebwayEmptyOverlay({ isGM: true, asPlayer: true, tool: "select" }), "");
    assert.equal(renderWebwayEmptyOverlay({ isGM: true, asPlayer: false, tool: "node" }), "");

    // Rail includes clear 1-line tool lead, quick corridor action on selected node, and Step 2/2 indicator
    const railSel = renderWebwayRail({ W, isGM: true, uiState: { tool: "select", editMode: true, sel: { kind: "node", id: "a" } } });
    assert.ok(railSel.includes("ww-tool-lead"));
    assert.ok(railSel.includes('data-wwact="start-corridor-from"'));

    const railNode = renderWebwayRail({ W, isGM: true, uiState: { tool: "node", editMode: true, nodeKind: "hub", stability: "stable", newRevealed: true } });
    assert.ok(railNode.includes('data-wwact="toggle-new-revealed"'));

    const railCorr = renderWebwayRail({ W, isGM: true, uiState: { tool: "corridor", editMode: true, corridorFrom: "a", corridorWidth: "medium", stability: "stable" } });
    assert.ok(railCorr.includes("ww-step-pill is-active") && railCorr.includes('data-wwact="cancel-corridor"'));

    // 2D hitTestWebway skips arterial edges when arterial layer is disabled
    const view = projectWebwayView(W, { isGM: true, asPlayer: false });
    const hitVisible = hitTestWebway(700, 500, view, 1, { arterial: true, secondary: true, breached: true });
    assert.equal(hitVisible?.kind, "edge");
    const hitHidden = hitTestWebway(700, 500, view, 1, { arterial: false, secondary: true, breached: true });
    assert.equal(hitHidden, null, "Hidden arterial layer edge must not be hit-tested");
  });
});
