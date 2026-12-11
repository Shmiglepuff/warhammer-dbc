// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — импорт журналов, расстановка и пакетные операции ГМа.
// ════════════════════════════════════════════════════════════════════════

import { canComplete, completeSystem } from "../sector-system.mjs";
import {
  NS, W, H, PALETTE, D, CB, atlas, rawEnvelope, saveAtlas, rid, plural,
  atlasSize, fitViewRect, activeAtlasId, activeAtlasName, activeAtlasMeta, placedElsewhereSet
} from "./state-storage.mjs";
import { inPoly, centroid, dist, distToEdge, clipHalf, rng, hashStr, blobPoly, scatterIn } from "./geometry.mjs";

/** Журналы, похожие на список миров: страницы с «Тип:» и «Население:». */
export function worldJournals() {
  return game.journal
    .filter(j => j.pages.contents.some(p => /Тип:/.test(p.text?.content || "") && /Население:/.test(p.text?.content || "")))
    .map(j => ({ id: j.id, name: j.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

/** Достроить все «пустые» системы активного сектора (звезда + главный мир). */
export async function completeAll() {
  if (!game.user.isGM) return;
  const A = atlas();
  const raw = rawEnvelope();
  const elsewhere = placedElsewhereSet(raw, activeAtlasId());
  const activeName = activeAtlasName().toLowerCase();
  const multi = Object.keys(raw?._extra || {}).length > 0;
  const list = game.actors.filter(a => {
    if (a.type !== "starSystem" || !canComplete(a)) return false;
    if (A.pos[a.id]) return true;
    if (elsewhere.has(a.id)) return false;
    if (!multi) return true;
    const sec = String(a.system?.sector || "").trim().toLowerCase();
    return !sec || sec === activeName;
  });
  if (!list.length) return;
  const ok = await foundry.applications.api.DialogV2.confirm({
    classes: ["warhammer-dbc", "wh-sx-dlg"], window: { title: "Достроить системы" },
    content: `<p>Генератор листа достроит ${list.length} ${plural(list.length, "систему", "системы", "систем")}: планеты, луны, пояса, станции и сигналы вокруг их звёзд. Главные миры получат физику, десятину, ресурсы, оборону и улучшения.</p><p>Существующие тела не меняются, кроме главного мира (он только дополняется).</p>`,
    rejectClose: false
  });
  if (!ok) return;
  let n = 0;
  for (const a of list) n += await completeSystem(a, { quiet: true });
  ui.notifications.info(`Достроено систем: ${list.length}, добавлено тел: ${n}.`);
}

/** Очистить карту (для своего сектора с нуля). Акторы систем не удаляются. */
export async function clearMap() {
  if (!game.user.isGM) return;
  const div = document.createElement("div");
  div.innerHTML = `<div class="sx-dlg">
    <p>Карта сектора будет очищена. Звёздные системы (акторы) <b>не удаляются</b> — они просто окажутся «не на карте».</p>
    <label class="sx-dlg-check"><input type="checkbox" name="shapes" checked/> Контуры: сектор, субсекторы, зоны</label>
    <label class="sx-dlg-check"><input type="checkbox" name="routes" checked/> Варп-маршруты и пометки картографа</label>
    <label class="sx-dlg-check"><input type="checkbox" name="pos" checked/> Расстановку систем и метки миров</label>
    <label class="sx-dlg-check"><input type="checkbox" name="ships" checked/> Корабли на карте и курсы</label>
    <label class="sx-dlg-check"><input type="checkbox" name="regions"/> Список регионов (субсекторов) в листах систем</label>
    <label class="sx-dlg-check"><input type="checkbox" name="name"/> Название сектора</label>
  </div>`;
  const res = await foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-sx-dlg"], window: { title: "Очистить карту сектора" }, content: div,
    ok: {
      label: "Очистить", icon: "fa-solid fa-broom",
      callback: (_e, b) => Object.fromEntries(["shapes", "routes", "pos", "ships", "regions", "name"].map(k => [k, b.form.elements[k].checked]))
    },
    rejectClose: false
  }).catch(() => null);
  if (!res) return;
  const A = atlas();
  if (res.shapes) { A.sectors = []; A.subsectors = []; A.zones = []; }
  if (res.routes) { A.routes = []; A.labels = []; }
  if (res.pos) { A.pos = {}; A.worlds = []; A.flags = {}; if (!res.routes) A.routes = []; }
  if (res.ships) { A.ships = {}; A.plan = null; A.jump = null; }
  D.sel = null; D.body = null; D.layer = "sector"; D.plan = null; D.course = null;
  const meta = activeAtlasMeta();
  await saveAtlas(A, { metaPatch: res.name ? { name: "Сектор" } : null });
  if (res.regions) await game.settings.set(NS, "regions", []);
  if (res.name && meta.primary) await game.settings.set(NS, "defaultSector", "");
  ui.notifications.info("Карта сектора очищена.");
}

/**
 * Разредить карту: тесные системы расталкиваются (минимальный зазор), не
 * покидая своего субсектора (контур с отступом от края). Маршруты, зоны и
 * подписи не трогаются — они ссылаются на системы, а не на координаты.
 */
export async function relaxAtlas(minD = 135, iters = 220) {
  if (!game.user.isGM) return;
  const A = atlas();
  const ids = Object.keys(A.pos).filter(id => game.actors.get(id));
  const P = Object.fromEntries(ids.map(id => [id, [...A.pos[id]]]));
  const cellOf = id => ([...A.subsectors].reverse().find(sb => inPoly(A.pos[id], sb.poly)) || A.sectors[0])?.poly || null;
  const cell = Object.fromEntries(ids.map(id => [id, cellOf(id)]));
  const cen = Object.fromEntries(ids.map(id => [id, cell[id] ? centroid(cell[id]) : P[id]]));
  for (let it = 0; it < iters; it++) {
    let moved = 0;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = P[ids[i]], b = P[ids[j]];
        let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 1e-3) { dx = 1; dy = 0; d = 1; }
        const push = (minD - d) * 0.25, ux = dx / d, uy = dy / d;
        a[0] -= ux * push; a[1] -= uy * push; b[0] += ux * push; b[1] += uy * push; moved++;
      }
    }
    for (const id of ids) {   // держим внутри своей ячейки, с отступом от края
      const poly = cell[id];
      if (!poly) continue;
      let guard = 0;
      while ((!inPoly(P[id], poly) || distToEdge(P[id], poly) < 34) && guard++ < 12) {
        P[id][0] += (cen[id][0] - P[id][0]) * 0.12;
        P[id][1] += (cen[id][1] - P[id][1]) * 0.12;
      }
    }
    if (!moved) break;
  }
  let changed = 0;
  for (const id of ids) {
    const np = P[id].map(Math.round);
    if (dist(np, A.pos[id]) > 2) { A.pos[id] = np; changed++; }
  }
  await saveAtlas(A);
  ui.notifications.info(`Разрежено: сдвинуто систем — ${changed}.`);
  return changed;
}

/** Расставить системы без места: в ячейке своего субсектора, без тесноты. */
export async function autoPlace() {
  if (!game.user.isGM) return;
  const A = atlas();
  const { w, h } = atlasSize(A);
  const raw = rawEnvelope();
  const elsewhere = placedElsewhereSet(raw, activeAtlasId());
  const activeName = activeAtlasName().toLowerCase();
  const multi = Object.keys(raw?._extra || {}).length > 0;
  const left = game.actors.filter(a => {
    if (a.type !== "starSystem" || A.pos[a.id] || elsewhere.has(a.id)) return false;
    if (!multi) return true;
    const sec = String(a.system?.sector || "").trim().toLowerCase();
    return !sec || sec === activeName;
  });
  if (!left.length) { ui.notifications.info("Все системы сектора уже на карте."); return; }
  const byRegion = {};
  for (const a of left) (byRegion[a.system.region || ""] ??= []).push(a);
  let ri = 0;
  for (const [reg, list] of Object.entries(byRegion)) {
    const sub = A.subsectors.find(s => s.name === reg);
    const area = sub ? sub.poly : [[60, 60], [w - 60, 60], [w - 60, h - 60], [60, h - 60]];
    const pts = scatterIn(area, list.length, Object.values(A.pos), hashStr(reg || "x") + ri++);
    list.forEach((a, i) => { A.pos[a.id] = pts[i]; });
  }
  await saveAtlas(A);
  ui.notifications.info(`Расставлено систем: ${left.length}. Переставить — перетаскиванием в «Редакторе карты».`);
}

// ════════════════════════════════════════════════════════════════════════
//  Импорт сектора из журнала → ЗВЁЗДНЫЕ СИСТЕМЫ
// ════════════════════════════════════════════════════════════════════════
const DIR_ANCHORS = [
  [/северо[- ]?запад/i, [380, 250]], [/северо[- ]?восто/i, [1640, 240]],
  [/юго[- ]?восто/i, [1580, 960]],   [/юго[- ]?запад/i, [420, 960]],
  [/север/i, [1000, 220]], [/восто/i, [1720, 600]], [/(юж|юг)/i, [1000, 990]],
  [/запад/i, [280, 600]], [/(ядр|центр)/i, [1000, 600]]
];

function anchorFor(title, text, w = W, h = H) {
  const sx = w / W, sy = h / H;
  for (const src of [title, text]) {
    if (!src) continue;
    for (const [re, pt] of DIR_ANCHORS) if (re.test(src)) return [Math.round(pt[0] * sx), Math.round(pt[1] * sy)];
  }
  return null;
}

function prettyTitle(t) {
  const small = new Set(["с", "и", "в", "на", "у", "о", "к", "по", "за", "из"]);
  return String(t).toLowerCase().split(/\s+/).map((w, i) => (i > 0 && small.has(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function parseWorldPage(html) {
  const src = String(html || "").replace(/<\/(p|h\d|li|div|tr)>/gi, "</$1>\n").replace(/<br\s*\/?>/gi, "\n");
  const doc = new DOMParser().parseFromString(src, "text/html");
  doc.querySelectorAll("script, style").forEach(el => el.remove());
  const t = doc.body?.textContent || "";
  const re = /(\d+)\.\s*([^\n]+?)\s*\n?\s*Тип:\s*([^\n]+?)\s*\n?\s*Население:\s*([^\n]+?)\s*\n?\s*Пояснение:\s*([\s\S]*?)(?=\n\s*\d+\.\s|\n\s*\(Примечание|$)/g;
  const out = [];
  let m;
  while ((m = re.exec(t))) {
    const desc = m[5].replace(/\s+/g, " ").trim();
    out.push({
      n: +m[1], name: m[2].trim(), type: m[3].trim(), pop: m[4].trim(), desc,
      sub: (desc.match(/субсектор[а-я]*\s+([А-ЯЁ][а-яё-]+(?:\s[А-ЯЁ][а-яё-]+)?)/) || [])[1] || ""
    });
  }
  return { text: t, worlds: out };
}

const STAR_WEIGHTS = [["yellowDwarf", 6], ["orangeDwarf", 5], ["redDwarf", 6], ["whiteStar", 3], ["blueGiant", 2], ["redGiant", 2], ["whiteDwarf", 1], ["variable", 1]];

function pickStar(seed) {
  const r = rng(seed)(), tot = STAR_WEIGHTS.reduce((s, x) => s + x[1], 0);
  let acc = 0;
  for (const [k, w] of STAR_WEIGHTS) { acc += w / tot; if (r <= acc) return k; }
  return "yellowDwarf";
}

/** Тип мира из журнала → поля главного тела и принадлежность системы. */
export function worldProfile(w) {
  const T = w.type, head = w.desc.slice(0, 200);
  const lost = /мёртв|мертв|потерян/i.test(T) && !/полупотерян/i.test(T);
  const chaos = /\(пал\)/i.test(T) || /военной банды|оскверн/i.test(head);
  const quarantine = /карантин/i.test(T);
  const forge = /кузн/i.test(T);
  const astartes = /крепост/i.test(T) && /орден[а-я]*.{0,40}(космическ|десантник)/i.test(head);
  const wc = forge ? "forge" : /улье/i.test(T) ? "hive" : /агро/i.test(T) ? "agri" : /кардинал/i.test(T) ? "cardinal"
    : /святил|сороритас/i.test(T) ? "shrine" : /кладбищ/i.test(T) ? "cemetery" : /крепост|дозор|военно/i.test(T) ? "fortress"
    : /промышлен|судострои|вулкан/i.test(T) ? "industrial" : /шахт|добыв|ледян|газов/i.test(T) ? "mining"
    : /пенитенц|штраф/i.test(T) ? "penal" : /дик/i.test(T) ? "feral" : /приграни/i.test(T) ? "frontier"
    : /наблюд|исследоват/i.test(T) ? "research" : quarantine ? "quarantine" : lost ? "" : "civilised";
  const bodyType = /газов/i.test(T) ? "gasGiant" : /орбитальн[а-я]* станци/i.test(T) ? "station" : "planet";
  const allegiance = chaos ? "chaos" : lost ? "abandoned" : forge ? "mechanicus" : astartes ? "astartes" : quarantine ? "unknown" : "imperial";
  const inhabitants = chaos ? ["heretics"] : lost ? ["uninhabited"] : forge ? ["mechanicus"] : astartes ? ["astartes", "imperium"] : ["imperium"];
  return {
    wc, bodyType, allegiance, inhabitants, lost, hidden: chaos || quarantine,
    key: /столиц|административный центр|политический центр|центр субсектора|крупнейший|духовный центр|главный/i.test(`${T} ${head.slice(0, 90)}`)
  };
}

export async function importJournal(journalId) {
  if (!game.user.isGM) return;
  const j = game.journal.get(journalId);
  if (!j) return;
  const A = atlas();
  const { w, h } = atlasSize(A);
  const sx = w / W, sy = h / H;
  const meta = activeAtlasMeta();
  const curName = meta.name && meta.name !== "Сектор" ? meta.name : "";
  const sectorName = curName || j.name;
  const existingNames = new Set(game.actors.filter(a => a.type === "starSystem").map(a => a.name.toLowerCase()));
  const groups = [];
  for (const page of j.pages.contents) {
    const { text, worlds } = parseWorldPage(page.text?.content);
    if (!worlds.length) continue;
    const subCount = {};
    for (const w of worlds) if (w.sub) subCount[w.sub] = (subCount[w.sub] || 0) + 1;
    const name = Object.entries(subCount).sort((a, b) => b[1] - a[1])[0]?.[0] || prettyTitle(page.name);
    let anchor = anchorFor(page.name, text, w, h)
      || [Math.round((300 + (groups.length % 4) * 460) * sx), Math.round((250 + Math.floor(groups.length / 4) * 380) * sy)];
    while (groups.some(g => dist(g.anchor, anchor) < 220 * Math.min(sx, sy))) {
      anchor = [Math.round(anchor[0] + 180 * sx), Math.round(anchor[1] + 130 * sy)];
    }
    groups.push({ name, anchor, page, worlds: worlds.filter(w => !existingNames.has(w.name.toLowerCase())) });
  }
  if (!groups.length) { ui.notifications.warn("В журнале не найдено записей миров."); return; }
  let sector = A.sectors[0];
  if (!sector) {
    sector = { id: rid(), name: sectorName, poly: blobPoly([w / 2, h / 2], Math.round(w * 0.47), Math.round(h * 0.454), hashStr(j.id), 26, 0.04), desc: "" };
    A.sectors.push(sector);
  }
  const polyXs = sector.poly.map(p => p[0]), polyYs = sector.poly.map(p => p[1]);
  const minX = Math.min(...polyXs) + 40, maxX = Math.max(...polyXs) - 40;
  const minY = Math.min(...polyYs) + 40, maxY = Math.max(...polyYs) - 40;
  for (const g of groups) {
    g.anchor = [
      Math.max(minX, Math.min(maxX, g.anchor[0])),
      Math.max(minY, Math.min(maxY, g.anchor[1]))
    ];
  }
  const sites = [...groups.map(g => g.anchor), ...A.subsectors.map(s => centroid(s.poly))];
  groups.forEach((g, gi) => {
    let cell = sector.poly.map(p => [...p]);
    sites.forEach((s, si) => { if (si !== gi) cell = clipHalf(cell, g.anchor, s); });
    if (cell.length < 3) cell = sector.poly.map(p => [...p]);
    g.cell = cell.map(p => p.map(Math.round));
  });
  const root = game.folders.find(f => f.type === "Actor" && f.name === `Сектор ${sectorName}`)
            || await Folder.create({ name: `Сектор ${sectorName}`, type: "Actor", color: "#3a2a1a" });
  const allPts = Object.values(A.pos);
  const regions = new Set(game.settings.get(NS, "regions") || []);
  let made = 0;
  for (const [gi, g] of groups.entries()) {
    if (!A.subsectors.some(s => s.name === g.name)) A.subsectors.push({ id: rid(), name: g.name, color: PALETTE[gi % PALETTE.length], poly: g.cell, desc: "" });
    regions.add(g.name);
    if (!g.worlds.length) continue;
    const folder = game.folders.find(f => f.type === "Actor" && f.name === g.name && f.folder?.id === root.id)
                || await Folder.create({ name: g.name, type: "Actor", folder: root.id });
    const pts = scatterIn(g.cell, g.worlds.length, allPts, hashStr(g.name));
    allPts.push(...pts);
    const docs = g.worlds.map((w, i) => {
      const pr = worldProfile(w);
      const starId = foundry.utils.randomID(16), worldId = foundry.utils.randomID(16);
      return {
        meta: { pos: pts[i], prof: pr, page: g.page.uuid },
        data: {
          name: w.name, type: "starSystem", img: "icons/svg/sun.svg", folder: folder.id,
          ownership: { default: pr.hidden ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
          system: {
            sector: sector.name, region: g.name, dominantStar: w.name, starConfig: "Одиночная",
            description: `${w.type}. Население: ${w.pop}.`,
            gmNotes: w.desc, inhabitants: pr.inhabitants, discovered: !pr.hidden
          },
          items: [
            { _id: starId, name: w.name, type: "celestialBody", img: "icons/svg/sun.svg", system: { bodyType: "star", starClass: pickStar(hashStr(w.name)), scouted: true } },
            {
              _id: worldId, name: w.name, type: "celestialBody", img: "systems/warhammer-dbc/assets/icons/gi/ringed-planet.svg", system: {
                bodyType: pr.bodyType, zone: "primaryBiosphere", parentId: starId, worldClass: pr.wc,
                allegiance: pr.allegiance, presence: w.type, scouted: !pr.hidden,
                description: `${w.type}. Население: ${w.pop}.`, gmNotes: w.desc,
                population: { size: w.pop, species: pr.lost ? "" : "люди", notes: "" }
              }
            }
          ]
        }
      };
    });
    const created = await Actor.createDocuments(docs.map(d => d.data), { keepEmbeddedIds: true });
    // Порядок возвращённых документов не гарантирован — сопоставляем через очередь на имя (поддерживает дубликаты).
    const byName = new Map();
    for (const d of docs) {
      const list = byName.get(d.data.name) || [];
      list.push(d);
      byName.set(d.data.name, list);
    }
    const fallbackPt = centroid(g.cell);
    for (const a of created) {
      const d = byName.get(a.name)?.shift();
      if (!d) continue;
      const pos = Array.isArray(d.meta.pos) && Number.isFinite(d.meta.pos[0]) && Number.isFinite(d.meta.pos[1])
        ? d.meta.pos
        : fallbackPt;
      A.pos[a.id] = pos;
      A.flags[a.id] = { journal: d.meta.page, key: d.meta.prof.key, lost: d.meta.prof.lost };
    }
    made += created.length;
  }
  await game.settings.set(NS, "regions", [...regions]);
  if (meta.primary && !game.settings.get(NS, "defaultSector")) await game.settings.set(NS, "defaultSector", sector.name);
  await saveAtlas(A, { metaPatch: { name: sector.name } });
  CB.setView(fitViewRect(A));
  ui.notifications.info(`Импорт «${j.name}»: создано систем ${made}, субсекторов ${groups.length}. Пояснения журнала — в заметках Мастера; скверна и карантин скрыты от игроков.`);
}

/** Старая метка мира → звёздная система. */
export async function worldToSystem(A, wid) {
  const w = A.worlds.find(x => x.id === wid);
  if (!w || !game.user.isGM) return;
  const actor = await Actor.create({
    name: w.name, type: "starSystem", img: "icons/svg/sun.svg",
    system: {
      sector: activeAtlasName() || "",
      region: w.sub || "",
      description: [w.type, w.pop && `Население: ${w.pop}`].filter(Boolean).join(". "),
      gmNotes: w.desc || ""
    }
  });
  if (!actor) return;
  A.pos[actor.id] = [w.x, w.y];
  for (const r of A.routes) { if (r.a === w.id) r.a = actor.id; if (r.b === w.id) r.b = actor.id; }
  A.worlds = A.worlds.filter(x => x.id !== w.id);
  D.sel = { kind: "system", id: actor.id };
  await saveAtlas(A);
}
