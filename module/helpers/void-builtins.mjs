// Книга Пустоты, с. 10. Установка In-build использует русское название
// из таблицы, а не произвольное название документа в пользовательском мире.
function systemOf(entry) { return entry.system || entry; }

export function builtInNodes(hull, catalog) {
  const h = systemOf(hull);
  const out = [];
  if (!h.voidId || h.kind !== "hull" || h.hull?.profilePowerUsed != null) return out;
  for (const p of h.shipProps || []) {
    if (p.key !== "inbuild" || !p.component || !Number.isInteger(p.count) || p.count < 1) continue;
    const label = p.component.replace(/ \((?:Н|НП|ПБ и ЛБ)\)$/, "");
    const candidates = catalog.filter(e => systemOf(e).voidName?.split("/").at(-1) === label);
    const category = Array.isArray(hull.folder) ? hull.folder.at(-1) : hull.folder;
    const entry = candidates.find(e => systemOf(e).hulls?.split(", ").includes(category)) ||
      candidates.find(e => systemOf(e).power * p.count === p.power) || candidates[0];
    if (!entry) continue;
    for (let i=0; i<p.count; i++) {
      const arc = p.component.endsWith("(Н)") ? "prow" : p.component.endsWith("(НП)") ? "dorsal" :
        p.component.endsWith("(ПБ и ЛБ)") ? (i%2 ? "port" : "star") : "";
      // Z — суммарное потребление всех Y экземпляров. Генераторы дают
      // полную мощность. Цена и место уже учтены в корпусе.
      const power = systemOf(entry).power < 0 ? systemOf(entry).power :
        Math.floor(p.power / p.count) + Number(i < p.power % p.count);
      out.push({ entry, arc, power, voidBuiltIn:h.voidId });
    }
  }
  return out;
}

export function asBuiltIn(data, node) {
  const s = data.system;
  Object.assign(s, { voidBuiltIn:node.voidBuiltIn, space:0, sp:0, power:node.power, quality:"common" });
  if (node.arc) s.weapon = { ...s.weapon, arc:node.arc };
  return data;
}

export async function hullWithBuiltIns(data) {
  if (data.system?.kind !== "hull" || !data.system?.voidId) return [data];
  const { SHIP_COMPONENTS } = await import("../constants/ship-components.mjs");
  const source = SHIP_COMPONENTS.find(c => c.system.voidId === data.system.voidId);
  const nodes = builtInNodes({ ...data, folder:source?.folder }, SHIP_COMPONENTS);
  return [data, ...nodes.map(node => {
    const item = structuredClone(node.entry);
    delete item.folder;
    return asBuiltIn(item,node);
  })];
}
