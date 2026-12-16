// module/apps/sector/webway/webway-generator.mjs
// Детерминированный (seeded) процедурный генератор сети Паутины Древних:
// Врата (включая интеграцию с сектором, варп-разломы и дольмены), Нексус-зоны со скрытыми
// линиями (строго без разломов и дольменов), коридоры 3 габаритов, лабиринты, скрытые тупики,
// хабы, терминалы разведки, карманные измерения, города-порты, особые территории и зоны стабильности.

import {
  WEBWAY_DEFAULT_W, WEBWAY_DEFAULT_H,
  WEBWAY_OWNERS, SPECIAL_TERRITORY_ARCHETYPES,
  pickFrom, generateNodeName, generateZoneName, generateSpecialTerritoryProfile
} from "./webway-catalog.mjs";
import {
  blankWebway, canConnectNexusLink, normalizeWebway, pointInWebwayZone, autoCollectTerminalIntel
} from "./webway-model.mjs";
import { webwaySphereRadius } from "./webway-meshes-gl.mjs";

function hashSeed(str) {
  let h = 2166136261;
  for (const ch of String(str || "webway")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createSeededRng(seedStr) {
  let s = hashSeed(seedStr);
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WEBWAY_SCALE_PRESETS = Object.freeze({
  branch:    { label: "Малая ветвь",          gates: 4,  rifts: 1, dolmens: 1, nexuses: 1, hubs: 2, terminals: 2, pockets: 1, cities: 1, specials: 2, junctions: 4,  deadEnds: 3, zones: 4 },
  region:    { label: "Регион Паутины",       gates: 6,  rifts: 2, dolmens: 1, nexuses: 1, hubs: 4, terminals: 3, pockets: 2, cities: 2, specials: 3, junctions: 7,  deadEnds: 5, zones: 6 },
  network:   { label: "Великая Сеть сектора", gates: 9,  rifts: 2, dolmens: 2, nexuses: 2, hubs: 6, terminals: 4, pockets: 3, cities: 3, specials: 4, junctions: 11, deadEnds: 7, zones: 8 },
  labyrinth: { label: "Исполинский Лабиринт", gates: 11, rifts: 3, dolmens: 2, nexuses: 2, hubs: 7, terminals: 5, pockets: 4, cities: 3, specials: 5, junctions: 16, deadEnds: 10, zones: 10 }
});

/**
 * Подобрать из контекста сектора существующие системы-кандидаты с вратами в Материуме
 * (warpGate, паутинный портал, дольмен, миры Аэльдари/Друкхари).
 */
export function scanSectorGateCandidates(systems = []) {
  const out = [];
  for (const sys of systems) {
    const actor = sys.actor;
    const bodies = actor?.items?.filter?.(i => i.type === "celestialBody") || [];
    let bestBody = null;
    let suggestedKind = "webwayGate";
    for (const b of bodies) {
      const bt = b.system?.bodyType || "";
      const txt = `${b.name || ""} ${b.system?.stationType || ""} ${b.system?.notes || ""} ${b.system?.presence || ""}`;
      if (/дольмен|некрон.*врат/i.test(txt)) { bestBody = b; suggestedKind = "dolmenGate"; break; }
      if (/паутин|webway|портал в коморру/i.test(txt)) { bestBody = b; suggestedKind = "webwayGate"; break; }
      if (bt === "warpGate") { bestBody = b; suggestedKind = "webwayGate"; }
    }
    if (!bestBody && sys.xenos) suggestedKind = "webwayGate";
    if (!bestBody && sys.chaos) suggestedKind = "warpRift";
    out.push({
      systemId: sys.id,
      systemName: sys.name,
      bodyId: bestBody?.id || "",
      bodyName: bestBody?.name || "",
      suggestedKind,
      priority: bestBody ? 3 : (sys.xenos ? 2 : (sys.chaos ? 1 : 0))
    });
  }
  out.sort((a, b) => b.priority - a.priority || a.systemName.localeCompare(b.systemName, "ru"));
  return out;
}

/**
 * Сгенерировать полную сеть Паутины.
 * @param {object} opts
 * @returns {object} нормализованный объект `webway`
 */
export function generateWebwayNetwork(opts = {}) {
  const scaleKey = WEBWAY_SCALE_PRESETS[opts.scale] ? opts.scale : "region";
  const preset = WEBWAY_SCALE_PRESETS[scaleKey];
  const seed = String(opts.seed || `ww-${Date.now().toString(36)}`);
  const rng = createSeededRng(seed);

  const W = Math.max(1800, Math.round(Number(opts.width) || WEBWAY_DEFAULT_W));
  const H = Math.max(1100, Math.round(Number(opts.height) || WEBWAY_DEFAULT_H));

  const counts = {
    gates:     Math.max(1, Number(opts.gates ?? preset.gates)),
    rifts:     Math.max(0, Number(opts.rifts ?? preset.rifts)),
    dolmens:   Math.max(0, Number(opts.dolmens ?? preset.dolmens)),
    nexuses:   Math.max(0, Number(opts.nexuses ?? preset.nexuses)),
    hubs:      Math.max(0, Number(opts.hubs ?? preset.hubs)),
    terminals: Math.max(0, Number(opts.terminals ?? preset.terminals)),
    pockets:   Math.max(0, Number(opts.pockets ?? preset.pockets)),
    cities:    Math.max(0, Number(opts.cities ?? preset.cities)),
    specials:  Math.max(0, Number(opts.specials ?? preset.specials)),
    junctions: Math.max(0, Number(opts.junctions ?? preset.junctions)),
    deadEnds:  Math.max(0, Number(opts.deadEnds ?? preset.deadEnds)),
    zones:     Math.max(0, Number(opts.zones ?? preset.zones))
  };

  // Запутанность лабиринта: 0..1 ("low" | "medium" | "high" | number)
  const labDensity = opts.labyrinth === "low" ? 0.25
    : opts.labyrinth === "high" ? 0.85
    : Number.isFinite(Number(opts.labyrinth)) ? Math.max(0, Math.min(1, Number(opts.labyrinth)))
    : 0.55;
  // Доля нарушенных зон: 0..1 ("calm" | "contested" | "breached" | number)
  const breachRatio = opts.instability === "calm" ? 0.18
    : opts.instability === "breached" ? 0.62
    : Number.isFinite(Number(opts.instability)) ? Math.max(0, Math.min(1, Number(opts.instability)))
    : 0.36;

  const revealInitial = Boolean(opts.revealAll);
  const sectorGates = Array.isArray(opts.sectorGates) ? opts.sectorGates : [];
  const specialArchetypes = Array.isArray(opts.specialArchetypes) && opts.specialArchetypes.length
    ? opts.specialArchetypes
    : SPECIAL_TERRITORY_ARCHETYPES.map(a => a.key);

  const usedNames = new Set(Array.isArray(opts.existingNames) ? opts.existingNames.map(s => String(s || "").trim()).filter(Boolean) : []);
  const nodes = [];
  const edges = [];
  const zones = [];
  let nid = 1, eid = 1, zid = 1;
  const nextId = (p, c) => `${p}_${hashSeed(seed).toString(36).slice(0, 4)}_${c}`;

  // Вспомогательная объёмная 3D-расстановка по ВСЕМУ голографическому шару (сферические слои + 3D-дистанция без наложений)
  const marginX = 140, marginY = 140;
  const cx = W * 0.5, cy = H * 0.5;
  const sphereR = webwaySphereRadius({ width: W, height: H });
  const maxSphR = sphereR * 0.84;
  const maxHorizX = Math.min(maxSphR, W * 0.5 - marginX);
  const maxHorizY = Math.min(maxSphR, H * 0.5 - marginY);

  const sampleSphereDir = (kind, owner) => {
    const theta = rng() * Math.PI * 2;
    const isDark = owner === "drukhari" || owner === "daemons";
    let cosPhi = rng() * 2 - 1; // равномерное распределение по всей сфере от южного (-1) до северного (+1) полюса!
    if (kind === "nexus") {
      cosPhi = 0.16 + rng() * 0.52;
    } else if (kind === "warpRift") {
      cosPhi = -0.90 + rng() * 0.68; // преимущественно нижняя и экваториальная полусфера прорывов
    } else if (kind === "dolmenGate") {
      cosPhi = -0.84 + rng() * 0.74;
    } else if (isDark) {
      cosPhi = -0.88 + rng() * 0.72;
    } else if (kind === "special") {
      cosPhi = -0.15 + rng() * 1.05;
    }
    cosPhi = Math.max(-0.92, Math.min(0.92, cosPhi));
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    return { dx: sinPhi * Math.cos(theta), dz: sinPhi * Math.sin(theta), dy: cosPhi };
  };

  const placePoint = (minDist, ringHint = "any", near = null, kind = "hub", owner = "") => {
    for (let attempt = 0; attempt < 110; attempt++) {
      let wx, wy, wz;
      if (near) {
        const dir = sampleSphereDir("deadEnd", "");
        const r = minDist * (1.15 + rng() * 1.10);
        wx = (near.x - cx) + dir.dx * r;
        wz = (near.y - cy) + dir.dz * r;
        wy = (near.z ?? 0) + dir.dy * r;
      } else {
        const dir = sampleSphereDir(kind, owner);
        let r;
        if (ringHint === "center") {
          r = maxSphR * (0.08 + rng() * 0.28);
        } else if (ringHint === "outer") {
          r = maxSphR * (0.64 + rng() * 0.22);
        } else {
          // Равномерно по объёму сферы (кубический корень сохраняет плотность в 3D-шаре!)
          r = maxSphR * (0.24 + 0.60 * Math.cbrt(rng()));
        }
        wx = dir.dx * r;
        wz = dir.dz * r;
        wy = dir.dy * r;
      }
      // Строго удерживаем точку внутри голографической сферы и границ 2D-поля
      const r3 = Math.hypot(wx, wy, wz);
      if (r3 > maxSphR && r3 > 1) {
        const s = maxSphR / r3;
        wx *= s; wy *= s; wz *= s;
      }
      wx = Math.max(-maxHorizX, Math.min(maxHorizX, wx));
      wz = Math.max(-maxHorizY, Math.min(maxHorizY, wz));
      const x = Math.round(cx + wx);
      const y = Math.round(cy + wz);
      const z = Math.round(wy);
      const dReq = attempt > 60 ? minDist * 0.72 : minDist;
      if (nodes.every(n => Math.hypot(n.x - x, n.y - y, (n.z ?? 0) - z) >= dReq)) {
        return { x, y, z };
      }
    }
    const dir = sampleSphereDir(kind, owner);
    const r = maxSphR * (0.35 + rng() * 0.45);
    return {
      x: Math.round(cx + Math.max(-maxHorizX, Math.min(maxHorizX, dir.dx * r))),
      y: Math.round(cy + Math.max(-maxHorizY, Math.min(maxHorizY, dir.dz * r))),
      z: Math.round(dir.dy * r)
    };
  };

  const pushNode = (kind, { ring = "any", near = null, minDist = 175, extra = {} } = {}) => {
    const pos = placePoint(minDist, ring, near, kind, extra.owner || "");
    const id = nextId("wn", nid++);
    const node = {
      id,
      kind,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      name: extra.name || generateNodeName(kind, rng, usedNames),
      stability: extra.stability || (kind === "warpRift" ? "breached" : "stable"),
      owner: extra.owner || "",
      deadEnd: Boolean(extra.deadEnd || kind === "deadEnd"),
      deadEndRevealed: Boolean(extra.deadEndRevealed || false),
      revealed: extra.revealed ?? revealInitial,
      scoutedByTerminal: false,
      gmOnly: Boolean(extra.gmOnly),
      linkedSystemId: extra.linkedSystemId || "",
      linkedBodyId: extra.linkedBodyId || "",
      linkedWorldId: extra.linkedWorldId || "",
      pocketSystemId: extra.pocketSystemId || "",
      intelNodeIds: [],
      intelEdgeIds: [],
      intelGranted: false,
      special: extra.special || null,
      notes: extra.notes || "",
      gmNotes: extra.gmNotes || ""
    };
    nodes.push(node);
    return node;
  };

  // 1. Нексус-зоны в центре Паутины
  const nexuses = [];
  for (let i = 0; i < counts.nexuses; i++) {
    nexuses.push(pushNode("nexus", {
      ring: "center",
      minDist: 340,
      extra: { revealed: true, notes: "Исполинские узловые врата Паутины со скрытой сетью переходов к Вратам сектора." }
    }));
  }

  // 2. Врата в Паутину (интегрируем существующие врата Материума с учётом их типа + генерируем новые)
  const webwayGates = [];
  const gatePool = sectorGates.filter(c => c.suggestedKind !== "warpRift" && c.suggestedKind !== "dolmenGate");
  const riftPool = sectorGates.filter(c => c.suggestedKind === "warpRift");
  const dolmenPool = sectorGates.filter(c => c.suggestedKind === "dolmenGate");
  for (let i = 0; i < counts.gates; i++) {
    const cand = gatePool.length ? gatePool.shift() : null;
    const gName = cand
      ? `Врата «${cand.systemName}»`
      : generateNodeName("webwayGate", rng, usedNames);
    usedNames.add(gName);
    webwayGates.push(pushNode("webwayGate", {
      ring: "outer",
      minDist: 175,
      extra: {
        name: gName,
        revealed: i === 0 ? true : revealInitial, // хотя бы 1 вход виден сразу как стартовая точка!
        linkedSystemId: cand?.systemId || "",
        linkedBodyId: cand?.bodyId || "",
        notes: cand
          ? `Точка входа-выхода, связанная с системой Материума «${cand.systemName}»${cand.bodyName ? ` (${cand.bodyName})` : ""}.`
          : "Древние врата Аэльдари, выходящие в Материум."
      }
    }));
  }

  // 3. Варп-разломы в Паутину и Дольменные врата (НИКОГДА не линкуются к Нексусам!)
  const riftNodes = [];
  for (let i = 0; i < counts.rifts; i++) {
    const cand = riftPool.length ? riftPool.shift() : null;
    const rName = cand ? `Разлом «${cand.systemName}»` : generateNodeName("warpRift", rng, usedNames);
    usedNames.add(rName);
    riftNodes.push(pushNode("warpRift", {
      ring: "outer",
      minDist: 170,
      extra: {
        name: rName,
        stability: "breached",
        owner: "daemons",
        linkedSystemId: cand?.systemId || "",
        linkedBodyId: cand?.bodyId || "",
        notes: cand
          ? `Кровоточащая брешь Имматериума, связанная с системой «${cand.systemName}».`
          : "Кровоточащая брешь Имматериума в стенке Паутины."
      }
    }));
  }
  const dolmenNodes = [];
  for (let i = 0; i < counts.dolmens; i++) {
    const cand = dolmenPool.length ? dolmenPool.shift() : null;
    const dName = cand ? `Дольмен «${cand.systemName}»` : generateNodeName("dolmenGate", rng, usedNames);
    usedNames.add(dName);
    dolmenNodes.push(pushNode("dolmenGate", {
      ring: "outer",
      minDist: 175,
      extra: {
        name: dName,
        stability: "stable",
        owner: "necrons",
        linkedSystemId: cand?.systemId || "",
        linkedBodyId: cand?.bodyId || "",
        notes: cand
          ? `Дольменные врата Некронов, пробитые из системы «${cand.systemName}».`
          : "Дольменные врата Некронов — насильственный пробой в ткань Паутины."
      }
    }));
  }

  // 4. Города-порты (огромные суб-порты Паутины)
  const cityOwners = ["abandoned", "daemons", "drukhari", "necrons", "aeldari", "ruined"];
  for (let i = 0; i < counts.cities; i++) {
    const owner = pickFrom(cityOwners, rng);
    const stability = owner === "daemons" ? "breached" : (rng() < breachRatio ? "breached" : "stable");
    pushNode("city", {
      ring: "any",
      minDist: 210,
      extra: {
        owner,
        stability,
        notes: `Огромный город-порт Паутины (${WEBWAY_OWNERS[owner].label}). Крупные причалы и многоуровневые шпили.`
      }
    });
  }

  // 5. Хабы Паутины (небольшие эльдарские порты и города)
  const hubOwners = ["abandoned", "ruined", "aeldari", "drukhari", "daemons", "necrons", "harlequins", "imperium"];
  for (let i = 0; i < counts.hubs; i++) {
    const owner = pickFrom(hubOwners, rng);
    const stability = owner === "daemons" ? "breached" : (rng() < breachRatio * 0.9 ? "breached" : "stable");
    pushNode("hub", {
      ring: "any",
      minDist: 160,
      extra: {
        owner,
        stability,
        notes: `Узловой хаб Паутины (${WEBWAY_OWNERS[owner].label}).`
      }
    });
  }

  // 6. Особые территории (Великие Библиотеки, Верфи, Порты и иные великие локации)
  const specialPool = [...specialArchetypes];
  for (let i = 0; i < counts.specials; i++) {
    const archKey = specialPool.length
      ? specialPool.splice(Math.floor(rng() * specialPool.length), 1)[0]
      : pickFrom(specialArchetypes, rng);
    const prof = generateSpecialTerritoryProfile(archKey, rng);
    let spName = prof.name;
    if (usedNames.has(spName)) spName = `${prof.category} ${i + 1}`;
    usedNames.add(spName);
    pushNode("special", {
      ring: "any",
      minDist: 185,
      extra: {
        name: spName,
        owner: prof.owner,
        stability: prof.owner === "daemons" ? "breached" : "stable",
        special: {
          archetypeKey: prof.archetypeKey,
          category: prof.category,
          icon: prof.icon,
          color: prof.color,
          halls: prof.halls,
          mechanics: prof.mechanics,
          hook: prof.hook
        },
        notes: `${prof.category}. ${prof.mechanics}`,
        gmNotes: `Зацепка: ${prof.hook}`
      }
    });
  }

  // 7. Карманные измерения (звёзды, планеты, суб-реальности — готовы к интеграции с генератором систем!)
  for (let i = 0; i < counts.pockets; i++) {
    const owner = pickFrom(["abandoned", "aeldari", "drukhari", "harlequins", "daemons"], rng);
    pushNode("pocket", {
      ring: "any",
      minDist: 185,
      extra: {
        owner,
        stability: owner === "daemons" ? "breached" : "stable",
        notes: "Карманное измерение внутри Паутины. Нажмите «Сгенерировать карманную систему», чтобы создать его звёзды и планеты."
      }
    });
  }

  // 8. Терминалы Паутины (разведданные по коридорам)
  const terminals = [];
  for (let i = 0; i < counts.terminals; i++) {
    terminals.push(pushNode("terminal", {
      ring: "any",
      minDist: 155,
      extra: {
        revealed: i === 0 ? true : revealInitial,
        notes: "Психокостяной навигационный терминал. Через ГМа открывает игрокам привязанные коридоры и узлы."
      }
    }));
  }

  // 9. Развилки лабиринта
  const labJunctions = [];
  const jCount = Math.round(counts.junctions * (0.65 + labDensity * 0.7));
  for (let i = 0; i < jCount; i++) {
    labJunctions.push(pushNode("junction", { ring: "any", minDist: 118 }));
  }

  // ── Соединяем коридоры (MST + магистрали + лабиринтные петли) ──
  const mainNodes = [...nodes]; // все, кроме будущих тупиков
  const edgeKeySet = new Set();
  const addEdge = (a, b, { widthClass = "medium", stability = "stable", isNexusLink = false, isDeadEnd = false, revealed = null } = {}) => {
    if (!a || !b || a.id === b.id) return null;
    if (isNexusLink && !canConnectNexusLink(a, b)) return null;
    const k = a.id < b.id ? `${a.id}|${b.id}|${isNexusLink ? "nx" : "c"}` : `${b.id}|${a.id}|${isNexusLink ? "nx" : "c"}`;
    if (edgeKeySet.has(k)) return null;
    edgeKeySet.add(k);
    const e = {
      id: nextId("we", eid++),
      a: a.id,
      b: b.id,
      widthClass,
      stability,
      isNexusLink,
      isDeadEnd,
      revealed: isNexusLink ? false : (revealed ?? revealInitial),
      scoutedByTerminal: false,
      gmOnly: false,
      bend: Math.round((rng() - 0.5) * (isNexusLink ? 86 : 44)),
      notes: ""
    };
    edges.push(e);
    return e;
  };

  // Определяем габарит коридора по типам соединяемых узлов
  const pickCorridorWidth = (a, b) => {
    const bigKinds = new Set(["nexus", "city", "pocket", "special"]);
    const midKinds = new Set(["webwayGate", "hub", "dolmenGate", "warpRift"]);
    if (bigKinds.has(a.kind) && bigKinds.has(b.kind)) return "giant";
    if ((bigKinds.has(a.kind) || bigKinds.has(b.kind)) && rng() < 0.52) return "giant";
    if ((midKinds.has(a.kind) || midKinds.has(b.kind)) && rng() < 0.62) return "medium";
    const r = rng();
    return r < 0.34 ? "narrow" : (r < 0.78 ? "medium" : "giant");
  };

  // Минимальное связующее дерево (Prim) — гарантирует связность всей Паутины
  if (mainNodes.length >= 2) {
    const inTree = new Set([mainNodes[0].id]);
    const treeList = [mainNodes[0]];
    const rest = new Set(mainNodes.slice(1));
    while (rest.size) {
      let bestU = null, bestV = null, bestD = Infinity;
      for (const u of treeList) {
        for (const v of rest) {
          const d = Math.hypot(u.x - v.x, u.y - v.y, (u.z ?? 0) - (v.z ?? 0));
          if (d < bestD) { bestD = d; bestU = u; bestV = v; }
        }
      }
      if (!bestV) break;
      rest.delete(bestV);
      inTree.add(bestV.id);
      treeList.push(bestV);
      const st = (bestU.stability === "breached" || bestV.stability === "breached")
        ? "breached"
        : (rng() < breachRatio * 0.6 ? "breached" : "stable");
      addEdge(bestU, bestV, { widthClass: pickCorridorWidth(bestU, bestV), stability: st });
    }
  }

  // Лабиринтные петли и обходные пути (пропорционально labDensity)
  const extraLoops = Math.max(2, Math.round(mainNodes.length * (0.28 + labDensity * 0.58)));
  for (let i = 0; i < extraLoops; i++) {
    const u = pickFrom(mainNodes, rng);
    const cands = mainNodes
      .filter(v => v.id !== u.id)
      .map(v => ({ v, d: Math.hypot(u.x - v.x, u.y - v.y, (u.z ?? 0) - (v.z ?? 0)) }))
      .sort((x, y) => x.d - y.d)
      .slice(0, 5);
    const pick = pickFrom(cands, rng);
    if (!pick) continue;
    const widthClass = rng() < 0.45 ? "narrow" : pickCorridorWidth(u, pick.v);
    const st = rng() < 0.08 ? "sealed" : (rng() < breachRatio ? "breached" : "stable");
    addEdge(u, pick.v, { widthClass, stability: st });
  }

  // Гарантировать наличие всех 3 типов габаритов (узкий, средний, гигантский)
  const normalEdges = edges.filter(e => !e.isNexusLink);
  for (const reqW of ["narrow", "medium", "giant"]) {
    if (normalEdges.length >= 3 && !normalEdges.some(e => e.widthClass === reqW)) {
      const idx = reqW === "narrow" ? 0 : (reqW === "medium" ? 1 : 2);
      if (normalEdges[idx]) normalEdges[idx].widthClass = reqW;
    }
  }

  // 10. Скрытые Нексус-линии (ТОЛЬКО Nexus -> webwayGate; НИКОГДА warpRift или dolmenGate!)
  for (const nx of nexuses) {
    const sortedGates = [...webwayGates].sort(
      (a, b) => Math.hypot(a.x - nx.x, a.y - nx.y, (a.z ?? 0) - (nx.z ?? 0))
        - Math.hypot(b.x - nx.x, b.y - nx.y, (b.z ?? 0) - (nx.z ?? 0))
    );
    const linkCount = Math.min(sortedGates.length, Math.max(2, Math.ceil(sortedGates.length * 0.72)));
    for (let i = 0; i < linkCount; i++) {
      addEdge(nx, sortedGates[i], {
        widthClass: "giant",
        stability: "stable",
        isNexusLink: true,
        revealed: false // невидимы для игроков!
      });
    }
  }

  // 11. Тупики (deadEnds) — отходят от развилок/хабов/врат; игроки узнают об обрыве только в конце!
  const anchorPool = [...labJunctions, ...nodes.filter(n => ["hub", "webwayGate", "terminal"].includes(n.kind))];
  const deadCount = Math.round(counts.deadEnds * (0.7 + labDensity * 0.6));
  for (let i = 0; i < deadCount && anchorPool.length; i++) {
    const anchor = pickFrom(anchorPool, rng);
    const dead = pushNode("deadEnd", {
      near: anchor,
      minDist: 105,
      extra: {
        deadEnd: true,
        deadEndRevealed: false,
        stability: rng() < 0.45 ? "breached" : "stable",
        revealed: false,
        notes: "Оборванный коридор Паутины. Игроки увидят обрыв только достигнув этого конца."
      }
    });
    addEdge(anchor, dead, {
      widthClass: rng() < 0.55 ? "narrow" : "medium",
      stability: dead.stability,
      isDeadEnd: true,
      revealed: anchor.revealed // сам вход в ветку виден, если виден узел-развилка!
    });
  }

  // 12. Зоны Паутины (Стабильные, Нарушенные, Варп-разломы, Туманности, Лабиринтные поля, Поля Безмолвия)
  const addZone = (kind, x, y, z, rx, ry) => {
    zones.push({
      id: nextId("wz", zid++),
      kind,
      name: generateZoneName(kind, rng),
      x: Math.round(x),
      y: Math.round(y),
      z: Number.isFinite(z) ? Math.round(z) : 0,
      rx: Math.round(rx),
      ry: Math.round(ry),
      rot: Math.round(((rng() - 0.5) * 0.7) * 100) / 100,
      revealed: kind === "stable" ? true : revealInitial,
      gmOnly: false
    });
  };

  // Вокруг каждого варп-разлома — зона Варп-разлома, вокруг дольмена — Поле Безмолвия
  for (const rf of riftNodes) addZone("warpTear", rf.x, rf.y, rf.z, 175 + rng() * 75, 135 + rng() * 60);
  for (const dm of dolmenNodes) addZone("necronNull", dm.x, dm.y, dm.z, 165 + rng() * 60, 130 + rng() * 50);

  const extraZoneKinds = ["stable", "breached", "webwayNebula", "labyrinthField", "breached", "webwayNebula"];
  for (let i = zones.length; i < counts.zones; i++) {
    const kind = extraZoneKinds[i % extraZoneKinds.length];
    const anchor = pickFrom(mainNodes, rng) || { x: W / 2, y: H / 2, z: 0 };
    addZone(kind, anchor.x + (rng() - 0.5) * 140, anchor.y + (rng() - 0.5) * 110, (anchor.z ?? 0) + (rng() - 0.5) * 120, 195 + rng() * 140, 145 + rng() * 95);
  }

  // Синхронизировать стабильность узлов, попавших в нарушенные/варп-зоны
  for (const n of nodes) {
    if (n.kind === "nexus") continue;
    for (const z of zones) {
      if ((z.kind === "breached" || z.kind === "warpTear") && pointInWebwayZone(n.x, n.y, z)) {
        n.stability = "breached";
      }
    }
  }

  // 13. Стартовое раскрытие: первые Врата + их ближайшие 1–2 коридора, чтобы карта не была пустой для игроков
  if (!revealInitial && webwayGates.length) {
    const startGate = webwayGates[0];
    startGate.revealed = true;
    for (const e of edges) {
      if (!e.isNexusLink && (e.a === startGate.id || e.b === startGate.id)) {
        e.revealed = true;
        const other = nodes.find(x => x.id === (e.a === startGate.id ? e.b : e.a));
        if (other && !other.deadEnd) other.revealed = true;
      }
    }
  }

  // 14. Автонаполнение разведданных для всех Терминалов Паутины
  const draft = normalizeWebway({ ...blankWebway({ width: W, height: H }), seed, nodes, edges, zones });
  for (const term of draft.nodes.filter(n => n.kind === "terminal")) {
    const intel = autoCollectTerminalIntel(draft, term.id, 2);
    term.intelNodeIds = intel.nodeIds;
    term.intelEdgeIds = intel.edgeIds;
  }
  return draft;
}
