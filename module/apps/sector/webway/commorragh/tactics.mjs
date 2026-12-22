// Pixel coordinates are shared by the artist's generator and Foundry. No grid baked into the image.
export function tacticalLayout(kind) {
  const covers = [],
    borders = [];
  const block = (x, y, w, h, style) => covers.push({ x, y, w, h, style });
  if (kind === "arena") {
    const point = (i) => [
      Math.round(1600 + 1310 * Math.cos((Math.PI * i) / 16)),
      Math.round(1180 + 1050 * Math.sin((Math.PI * i) / 16))
    ];
    for (let i = 0; i < 32; i++) {
      if (i !== 7 && i !== 8 && i !== 23 && i !== 24) borders.push([...point(i), ...point(i + 1)]);
    }
    for (const x of [800, 2200]) for (const y of [600, 1500]) block(x, y, 200, 200, "pylon");
    for (const x of [1100, 1900]) block(x, 1000, 200, 300, "blade");
    for (const y of [500, 1700]) block(1500, y, 200, 100, "blade");
  } else if (kind === "docks") {
    for (const x of [500, 2700]) borders.push([x, 0, x, 2400]);
    for (const [x, y, w, h] of [
      [600, 300, 400, 200],
      [1000, 500, 200, 200],
      [2200, 200, 300, 300],
      [1700, 600, 300, 200],
      [700, 1000, 200, 300],
      [1300, 1100, 200, 200],
      [2100, 1200, 400, 200],
      [1000, 1600, 300, 200],
      [600, 1900, 300, 300],
      [2000, 1700, 300, 300],
      [2300, 2100, 200, 200]
    ])
      block(x, y, w, h, "cargo");
  } else {
    for (const x of [400, 2800]) borders.push([x, 0, x, 2400]);
    for (const x of [800, 2200]) for (const y of [400, 1000, 1600]) block(x, y, 200, 200, "pylon");
    for (const x of [400, 2400]) for (const y of [700, 1400]) block(x, y, 400, 100, "blade");
    block(1400, 300, 400, 200, "altar");
    for (const x of [1100, 1900]) block(x, 1300, 200, 100, "blade");
  }
  return { borders, covers };
}

export function tacticalScene(n, { atlasId, kind }) {
  const type = ["arena", "docks", "spire"].includes(kind) ? kind : "spire";
  const empty = kind === "empty";
  const { borders, covers } = empty ? { borders: [], covers: [] } : tacticalLayout(type);
  const walls = borders.map((c) => ({ c }));
  for (const { x, y, w, h } of covers) {
    for (const c of [
      [x, y, x + w, y],
      [x + w, y, x + w, y + h],
      [x + w, y + h, x, y + h],
      [x, y + h, x, y]
    ])
      walls.push({ c });
  }
  // Foundry 14 stores the background on the level. A top-level background is
  // discarded when creating a scene, even though its walls still appear.
  const src = empty ? null : "systems/warhammer-dbc/assets/sector/commorragh-battlemaps/" + type + ".webp";
  const color = "#100e11";
  const levelId = "defaultLevel0000";
  const backdrop = globalThis.foundry?.documents?.Level || globalThis.foundry?.documents?.BaseLevel || globalThis.game?.release?.generation >= 14
    ? {
        initialLevel: levelId,
        levels: [{ _id: levelId, name: "Основной уровень", background: { src, color }, elevation: { bottom: 0, top: 20 } }]
      }
    : { background: { src }, backgroundColor: color };
  return {
    name: n.name,
    width: 3200,
    height: 2400,
    padding: 0,
    grid: { size: 100, type: 1, distance: 1, units: "м" },
    ...backdrop,
    active: false,
    navigation: false,
    walls,
    flags: { "warhammer-dbc": { commorragh: { atlasId, nodeId: n.id } } }
  };
}
