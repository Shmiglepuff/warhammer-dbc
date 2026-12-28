// Единая форма техночары для компендиума и сверки изученных сил.
export function toTechPowerDoc(p) {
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
