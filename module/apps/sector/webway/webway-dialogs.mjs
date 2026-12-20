// module/apps/sector/webway/webway-dialogs.mjs
// Диалоги Паутины: процедурный Генератор Сети, Генератор Особых Территорий,
// создание уникальных Врат на карте сектора, генератор Карманной Звёздной Системы и карточки в чат.

import { WhDialog } from "../../../helpers/dialog.mjs";
import { esc } from "../../../helpers/html.mjs";
import { STAR_CONFIGS, generateSystem } from "../../../constants/star-system.mjs";
import { NS, atlasSize, rid } from "../state-storage.mjs";
import {
  WEBWAY_OWNERS, WEBWAY_STABILITY, SPECIAL_TERRITORY_ARCHETYPES,
  generateSpecialTerritoryProfile
} from "./webway-catalog.mjs";
import {
  WEBWAY_SCALE_PRESETS, scanSectorGateCandidates, generateWebwayNetwork
} from "./webway-generator.mjs";
import { makeWebwayId, isVaultOfThousandPaths, VAULT_OF_THOUSAND_PATHS_NAME } from "./webway-model.mjs";
import { COMMORRAGH_STRATA } from "./webway-diorama-data.mjs";
import {
  DIORAMA_BIOME_PRESETS, DIORAMA_LAYOUTS, DIORAMA_SCALE_PRESETS,
  inferDioramaPresetForNode, generateDioramaLayout
} from "./webway-diorama-generator.mjs";

/**
 * Безопасное слияние двух сетей Паутины без коллизий ID.
 * Канонический инвариант: «Свод Тысячи Троп» всегда один — при дополнении текущей сети
 * входящий «Свод Тысячи Троп» не дублируется, а его связи аккуратно переподключаются к существующему.
 */
export function mergeWebwayNetworks(base, incoming) {
  if (!base?.nodes?.length) return incoming;
  if (!incoming?.nodes?.length) return base;
  const usedN = new Set((base.nodes || []).map(n => n.id));
  const usedE = new Set((base.edges || []).map(e => e.id));
  const usedZ = new Set((base.zones || []).map(z => z.id));
  const existingPairKeys = new Set(
    (base.edges || []).map(e => `${e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`}|${e.isNexusLink ? 1 : 0}`)
  );
  const existingVault = (base.nodes || []).find(n => isVaultOfThousandPaths(n)) || null;
  let keptVaultId = existingVault?.id || "";
  const nMap = new Map();
  const eMap = new Map();

  const newNodes = [];
  for (const n of (incoming.nodes || [])) {
    if (isVaultOfThousandPaths(n)) {
      if (keptVaultId) {
        nMap.set(n.id, keptVaultId);
        continue;
      }
      let id = n.id;
      while (usedN.has(id)) id = makeWebwayId("wn");
      usedN.add(id);
      keptVaultId = id;
      nMap.set(n.id, id);
      newNodes.push({ ...n, id });
      continue;
    }
    let id = n.id;
    while (usedN.has(id)) id = makeWebwayId("wn");
    usedN.add(id);
    nMap.set(n.id, id);
    newNodes.push({ ...n, id });
  }

  const newEdges = [];
  for (const e of (incoming.edges || [])) {
    const a = nMap.get(e.a) || e.a;
    const b = nMap.get(e.b) || e.b;
    if (!a || !b || a === b) continue;
    const pk = `${a < b ? `${a}|${b}` : `${b}|${a}`}|${e.isNexusLink ? 1 : 0}`;
    if (existingPairKeys.has(pk)) continue;
    existingPairKeys.add(pk);
    let id = e.id;
    while (usedE.has(id)) id = makeWebwayId("we");
    usedE.add(id);
    eMap.set(e.id, id);
    newEdges.push({ ...e, id, a, b });
  }
  for (const n of newNodes) {
    if (n.intelNodeIds?.length) n.intelNodeIds = [...new Set(n.intelNodeIds.map(x => nMap.get(x) || x).filter(x => x !== n.id))];
    if (n.intelEdgeIds?.length) n.intelEdgeIds = [...new Set(n.intelEdgeIds.map(x => eMap.get(x)).filter(Boolean))];
  }
  const newZones = (incoming.zones || []).map(z => {
    let id = z.id;
    while (usedZ.has(id)) id = makeWebwayId("wz");
    usedZ.add(id);
    return { ...z, id };
  });
  const mergedDioramas = { ...(base.dioramas && typeof base.dioramas === "object" ? base.dioramas : {}) };
  if (incoming.dioramas && typeof incoming.dioramas === "object") {
    for (const [dk, dv] of Object.entries(incoming.dioramas)) {
      if (!dk || !dv || typeof dv !== "object") continue;
      const mappedKey = dk === "commorragh" ? "commorragh" : (nMap.get(dk) || dk);
      if (!mergedDioramas[mappedKey]) mergedDioramas[mappedKey] = { ...dv, id: mappedKey };
    }
  }
  return {
    ...base,
    nodes: [...(base.nodes || []), ...newNodes],
    edges: [...(base.edges || []), ...newEdges],
    zones: [...(base.zones || []), ...newZones],
    dioramas: mergedDioramas
  };
}

const WW_DLG_OPT = { width: 700, classes: ["warhammer-dbc", "wh-dialog", "wh-sx-dlg", "ww-dialog-wrap"] };

/** Открыть диалог полного процедурного генератора Паутины. */
export function openWebwayGeneratorDialog({ ctx, currentWebway, onGenerated }) {
  const candidates = scanSectorGateCandidates(ctx?.systems || []);
  const defScale = "region";
  const defP = WEBWAY_SCALE_PRESETS[defScale];
  const initSeed = `ww-${Math.floor(10000 + Math.random() * 89999)}`;

  const archChecks = SPECIAL_TERRITORY_ARCHETYPES.map(a => `
    <label class="ww-chk">
      <input type="checkbox" class="ww-arch-chk" value="${esc(a.key)}" checked/>
      <span><i class="fa-solid ${esc(a.icon)}" style="color:${esc(a.color)};width:14px"></i> ${esc(a.category)}</span>
    </label>`).join("");

  const content = `<div class="ww-gen-dlg">
    <h4><i class="fa-solid fa-dharmachakra"></i> Параметры сети Паутины</h4>
    <div class="ww-gen-grid">
      <label>Масштаб сети
        <select id="ww-scale">
          ${Object.entries(WEBWAY_SCALE_PRESETS).map(([k, p]) => `<option value="${esc(k)}" ${k === defScale ? "selected" : ""}>${esc(p.label)}</option>`).join("")}
        </select>
      </label>
      <label>Запутанность лабиринта
        <select id="ww-lab">
          <option value="low">Умеренная (читаемые тракты)</option>
          <option value="medium" selected>Высокая (переплетение)</option>
          <option value="high">Безумный лабиринт</option>
        </select>
      </label>
      <label>Стабильность стен
        <select id="ww-instab">
          <option value="calm">Спокойная (18% брешей)</option>
          <option value="contested" selected>Спорная (36% брешей)</option>
          <option value="breached">Разорванная (62% брешей)</option>
        </select>
      </label>
    </div>

    <div class="ww-gen-grid two">
      <label>Зерно генерации (Seed)
        <input type="text" id="ww-seed" value="${esc(initSeed)}"/>
      </label>
      <label>Режим записи
        <select id="ww-mode">
          <option value="replace" selected>Сгенерировать новую сеть</option>
          <option value="merge">Дополнить текущую сеть новыми узлами</option>
        </select>
      </label>
    </div>

    <h4><i class="fa-solid fa-torii-gate"></i> Состав узлов и территорий</h4>
    <div class="ww-gen-grid">
      <label>Врата в Паутину <input type="number" id="ww-c-gates" min="1" max="24" value="${defP.gates}"/></label>
      <label>Варп-разломы <input type="number" id="ww-c-rifts" min="0" max="12" value="${defP.rifts}"/></label>
      <label>Дольменные врата <input type="number" id="ww-c-dolmens" min="0" max="10" value="${defP.dolmens}"/></label>
      <label>Нексус-зоны <input type="number" id="ww-c-nexuses" min="0" max="6" value="${defP.nexuses}"/></label>
      <label>Хабы (порты/заставы) <input type="number" id="ww-c-hubs" min="0" max="16" value="${defP.hubs}"/></label>
      <label>Терминалы разведки <input type="number" id="ww-c-terminals" min="0" max="12" value="${defP.terminals}"/></label>
      <label>Карманные измерения <input type="number" id="ww-c-pockets" min="0" max="10" value="${defP.pockets}"/></label>
      <label>Города-порты <input type="number" id="ww-c-cities" min="0" max="10" value="${defP.cities}"/></label>
      <label>Особые территории <input type="number" id="ww-c-specials" min="0" max="12" value="${defP.specials}"/></label>
      <label>Развилки лабиринта <input type="number" id="ww-c-junctions" min="0" max="30" value="${defP.junctions}"/></label>
      <label>Скрытые тупики <input type="number" id="ww-c-deadEnds" min="0" max="18" value="${defP.deadEnds}"/></label>
      <label>Зоны (штормы/туманности) <input type="number" id="ww-c-zones" min="0" max="16" value="${defP.zones}"/></label>
    </div>

    <h4><i class="fa-solid fa-link"></i> Интеграция и туман войны</h4>
    <div class="ww-chk-grid">
      <label class="ww-chk">
        <input type="checkbox" id="ww-import-gates" ${candidates.length ? "checked" : ""}/>
        <span>Связать с системами/вратами сектора (найдено: ${candidates.length})</span>
      </label>
      <label class="ww-chk">
        <input type="checkbox" id="ww-reveal-all"/>
        <span>Открыть всю карту игрокам сразу (иначе — туман и терминалы)</span>
      </label>
    </div>

    <h4><i class="fa-solid fa-book-journal-whills"></i> Разрешённые Особые территории</h4>
    <div class="ww-chk-grid">${archChecks}</div>
  </div>`;

  new WhDialog({
    title: "Генератор Паутины Древних",
    content,
    buttons: {
      generate: {
        icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
        label: "Сгенерировать Паутину",
        callback: html => {
          const val = sel => html.find(sel).val();
          const num = (sel, fb) => {
            const raw = val(sel);
            if (raw === "" || raw == null) return fb;
            const parsed = Number(raw);
            return Number.isFinite(parsed) ? Math.max(0, parsed) : fb;
          };
          const importGates = html.find("#ww-import-gates").is(":checked");
          const revealAll = html.find("#ww-reveal-all").is(":checked");
          const mode = String(val("#ww-mode") || "replace");
          const specialArchetypes = html.find(".ww-arch-chk:checked").map((_i, el) => el.value).get();

          const existingNames = (mode === "merge" && currentWebway?.nodes?.length)
            ? currentWebway.nodes.map(n => n.name).filter(Boolean)
            : [];
          if (mode === "merge" && (currentWebway?.nodes || []).some(n => isVaultOfThousandPaths(n))) {
            existingNames.push(VAULT_OF_THOUSAND_PATHS_NAME);
          }

          const generated = generateWebwayNetwork({
            scale: String(val("#ww-scale") || "region"),
            seed: String(val("#ww-seed") || initSeed).trim(),
            labyrinth: String(val("#ww-lab") || "medium"),
            instability: String(val("#ww-instab") || "contested"),
            gates: Math.max(1, num("#ww-c-gates", defP.gates)),
            rifts: num("#ww-c-rifts", defP.rifts),
            dolmens: num("#ww-c-dolmens", defP.dolmens),
            nexuses: num("#ww-c-nexuses", defP.nexuses),
            hubs: num("#ww-c-hubs", defP.hubs),
            terminals: num("#ww-c-terminals", defP.terminals),
            pockets: num("#ww-c-pockets", defP.pockets),
            cities: num("#ww-c-cities", defP.cities),
            specials: num("#ww-c-specials", defP.specials),
            junctions: num("#ww-c-junctions", defP.junctions),
            deadEnds: num("#ww-c-deadEnds", defP.deadEnds),
            zones: num("#ww-c-zones", defP.zones),
            sectorGates: importGates ? candidates : [],
            existingNames,
            revealAll,
            specialArchetypes
          });

          if (mode === "merge" && currentWebway?.nodes?.length) {
            onGenerated?.(mergeWebwayNetworks(currentWebway, generated), { mode: "merge", generated });
          } else {
            onGenerated?.(generated, { mode: "replace", generated });
          }
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "generate",
    render: html => {
      html.find("#ww-scale").on("change", ev => {
        const key = ev.currentTarget.value;
        const p = WEBWAY_SCALE_PRESETS[key];
        if (!p) return;
        for (const k of ["gates", "rifts", "dolmens", "nexuses", "hubs", "terminals", "pockets", "cities", "specials", "junctions", "deadEnds", "zones"]) {
          html.find(`#ww-c-${k}`).val(p[k]);
        }
      });
    }
  }, WW_DLG_OPT).render(true);
}

/** Открыть отдельный Генератор Особых Территорий (Великие Библиотеки, Верфи, Порты и др.). */
export function openSpecialTerritoryDialog({ initialArchetype = "", onCreate }) {
  let draft = generateSpecialTerritoryProfile(initialArchetype || "", Math.random);

  const renderPreviewHtml = d => `
    <div class="ww-sp-head">
      <i class="fa-solid ${esc(d.icon)}" style="color:${esc(d.color)}"></i>
      <div>
        <div class="ww-sp-cat">${esc(d.category)}</div>
        <div class="ww-sp-title">${esc(d.name)}</div>
      </div>
    </div>
    <div class="ww-sp-row"><b>Ключевые залы:</b> ${d.halls.map(h => esc(h)).join(" · ")}</div>
    <div class="ww-sp-row is-mech"><b>Механика:</b> ${esc(d.mechanics)}</div>
    <div class="ww-sp-row is-hook"><b>Зацепка ГМа:</b> ${esc(d.hook)}</div>`;

  const content = `<div class="ww-gen-dlg">
    <h4><i class="fa-solid fa-book-journal-whills"></i> Генератор Особых Территорий Паутины</h4>
    <div class="ww-gen-grid">
      <label>Категория территории
        <select id="ww-sp-arch">
          <option value="">Случайная категория</option>
          ${SPECIAL_TERRITORY_ARCHETYPES.map(a => `<option value="${esc(a.key)}" ${a.key === draft.archetypeKey ? "selected" : ""}>${esc(a.category)}</option>`).join("")}
        </select>
      </label>
      <label>Контроль / Состояние
        <select id="ww-sp-owner">
          ${Object.entries(WEBWAY_OWNERS).map(([k, o]) => `<option value="${esc(k)}" ${k === draft.owner ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
        </select>
      </label>
      <label>Стабильность
        <select id="ww-sp-stab">
          ${Object.entries(WEBWAY_STABILITY).map(([k, s]) => `<option value="${esc(k)}" ${k === "stable" ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
        </select>
      </label>
    </div>
    <label>Название (можно изменить вручную)
      <input type="text" id="ww-sp-name" value="${esc(draft.name)}"/>
    </label>
    <div id="ww-sp-preview" class="ww-sp-preview">${renderPreviewHtml(draft)}</div>
    <div class="ww-sp-actions">
      <button type="button" id="ww-sp-reroll" class="ww-sp-reroll">
        <i class="fa-solid fa-dice"></i> Перебросить опись
      </button>
    </div>
  </div>`;

  new WhDialog({
    title: "Генератор Особых Территорий Паутины",
    content,
    buttons: {
      place: {
        icon: '<i class="fa-solid fa-plus"></i>',
        label: "Создать на карте Паутины",
        callback: html => {
          const customName = String(html.find("#ww-sp-name").val() || "").trim() || draft.name;
          const owner = String(html.find("#ww-sp-owner").val() || draft.owner || "abandoned");
          const stability = String(html.find("#ww-sp-stab").val() || "stable");
          onCreate?.({
            ...draft,
            name: customName,
            owner,
            stability
          });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "place",
    render: html => {
      const reroll = () => {
        const archKey = String(html.find("#ww-sp-arch").val() || "");
        draft = generateSpecialTerritoryProfile(archKey, Math.random);
        html.find("#ww-sp-name").val(draft.name);
        html.find("#ww-sp-owner").val(draft.owner);
        html.find("#ww-sp-preview").html(renderPreviewHtml(draft));
      };
      html.find("#ww-sp-arch").on("change", reroll);
      html.find("#ww-sp-reroll").on("click", reroll);
    }
  }, { width: 580, classes: ["warhammer-dbc", "wh-dialog", "wh-sx-dlg", "ww-dialog-wrap"] }).render(true);
}

/**
 * Подобрать свободную точку на карте сектора («посреди нигде») вдали от существующих звёзд
 * для размещения уникальных Врат в Паутину / Варп-разлома / Дольмена.
 */
function pickRemoteSectorPoint(A) {
  const { w, h } = atlasSize(A);
  const occupied = [
    ...Object.values(A?.pos || {}).filter(p => Array.isArray(p) && p.length >= 2),
    ...(A?.worlds || []).map(x => [x.x, x.y])
  ];
  let best = [Math.round(w * 0.5), Math.round(h * 0.5)];
  let bestScore = -1;
  for (let i = 0; i < 48; i++) {
    const x = Math.round(w * (0.12 + Math.random() * 0.76));
    const y = Math.round(h * (0.12 + Math.random() * 0.76));
    let minD = Infinity;
    for (const [ox, oy] of occupied) {
      const d = Math.hypot(x - ox, y - oy);
      if (d < minD) minD = d;
    }
    if (!occupied.length) return [x, y];
    if (minD > bestScore) { bestScore = minD; best = [x, y]; }
  }
  return best;
}

/** Диалог создания уникальных Врат в Паутину «посреди нигде» на карте сектора (в `A.worlds`). */
export function openCreateSectorGateDialog({ node, ctx, onCreated }) {
  const A = ctx?.A;
  const [dx, dy] = pickRemoteSectorPoint(A);
  const { w, h } = atlasSize(A);
  const kindLabel = node.kind === "dolmenGate"
    ? "Дольменные врата Некронов"
    : node.kind === "warpRift"
      ? "Варп-разлом в Паутину"
      : "Врата в Паутину";
  const loyaltyDefault = node.kind === "dolmenGate"
    ? "Некроны"
    : node.kind === "warpRift"
      ? "Имматериум"
      : "Аэльдари / Неизведано";

  const content = `<div class="ww-gen-dlg">
    <h4><i class="fa-solid fa-torii-gate"></i> Создать уникальные врата на карте сектора</h4>
    <p class="ww-dlg-note">На карте сектора Материума появится отдельная точка-маркер («посреди нигде»), двусторонне связанная с этим узлом Паутины.</p>
    <div class="ww-gen-grid two">
      <label>Название на карте сектора
        <input type="text" id="ww-sg-name" value="${esc(node.name)}"/>
      </label>
      <label>Тип объекта
        <input type="text" id="ww-sg-type" value="${esc(kindLabel)}"/>
      </label>
      <label>Координата X (0..${w})
        <input type="number" id="ww-sg-x" min="40" max="${w - 40}" value="${dx}"/>
      </label>
      <label>Координата Y (0..${h})
        <input type="number" id="ww-sg-y" min="40" max="${h - 40}" value="${dy}"/>
      </label>
    </div>
    <label class="ww-chk">
      <input type="checkbox" id="ww-sg-gmonly" ${node.gmOnly || !node.revealed ? "checked" : ""}/>
      <span>Скрыть точку на карте сектора от игроков (только ГМ)</span>
    </label>
  </div>`;

  new WhDialog({
    title: "Разместить врата на карте сектора",
    content,
    buttons: {
      create: {
        icon: '<i class="fa-solid fa-map-pin"></i>',
        label: "Создать на карте сектора",
        callback: html => {
          const name = String(html.find("#ww-sg-name").val() || "").trim() || node.name;
          const type = String(html.find("#ww-sg-type").val() || "").trim() || kindLabel;
          const x = Math.max(40, Math.min(w - 40, Number(html.find("#ww-sg-x").val()) || dx));
          const y = Math.max(40, Math.min(h - 40, Number(html.find("#ww-sg-y").val()) || dy));
          const gmOnly = html.find("#ww-sg-gmonly").is(":checked");
          const worldEntry = {
            id: rid("wwg"),
            name,
            type,
            sub: "Пустота (Врата Паутины)",
            x: Math.round(x),
            y: Math.round(y),
            tithe: "Нет",
            loyalty: loyaltyDefault,
            population: "Неизвестно",
            desc: node.notes || `${type}. Ведёт напрямую в Паутину Древних (${node.name}).`,
            gmOnly,
            webwayNodeId: node.id,
            webwayKind: node.kind
          };
          onCreated?.(worldEntry);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "create"
  }, { width: 500, classes: ["warhammer-dbc", "wh-dialog", "wh-sx-dlg", "ww-dialog-wrap"] }).render(true);
}

/**
 * Создать полноценного актёра `starSystem` для Карманного Измерения Паутины
 * через штатный `generateSystem`, пометить флагом `webwayPocket: true`
 * (чтобы карманная звезда не засоряла список неразмещённых систем Материума).
 */
export async function generatePocketStarSystem({ node, sectorName = "Паутина" }) {
  if (!game.user?.isGM) return null;
  const avoid = new Set(game.actors.filter(a => a.type === "starSystem").map(a => a.name));
  const inh = node.owner === "drukhari" || node.owner === "aeldari" || node.owner === "harlequins" || node.owner === "necrons"
    ? ["xenos"]
    : node.owner === "daemons"
      ? ["heretics"]
      : node.owner === "imperium"
        ? ["imperium"]
        : [];
  const xenosSpecies = node.owner === "drukhari"
    ? "Друкхари"
    : node.owner === "necrons"
      ? "Некроны"
      : node.owner === "harlequins"
        ? "Арлекины"
        : "Аэльдари";

  const { features, baseName, config, bodies } = generateSystem({
    inhabitants: inh,
    xenosSpecies,
    density: "sparse",
    bodyCount: 0,
    guaranteedBodies: { warpGate: 1 },
    stars: 1,
    starClass: null,
    life: "auto",
    lifeType: "auto",
    anomalies: "many",
    encounters: "auto",
    useNames: true,
    avoid
  });

  const starName = bodies.find(b => b.system?.bodyType === "star")?.name || baseName || node.name;
  const sysName = (node.name || "").trim() || baseName || "Карманное измерение";
  const actor = await Actor.create({
    name: sysName,
    type: "starSystem",
    ownership: { default: node.revealed && !node.gmOnly ? 2 : 0 },
    flags: {
      [NS]: {
        webwayPocket: true,
        webwayNodeId: node.id
      }
    },
    system: {
      sector: sectorName,
      region: "Карманное измерение Паутины",
      dominantStar: starName,
      starConfig: STAR_CONFIGS[config] || "",
      inhabitants: inh,
      xenosSpecies: inh.includes("xenos") ? xenosSpecies : "",
      systemFeatures: [...new Set([...(features || []), "stellarAnomaly"])],
      description: `Карманное измерение внутри Паутины Древних (${sysName}). ${node.notes || ""}`.trim()
    }
  });
  if (actor && bodies?.length) {
    await actor.createEmbeddedDocuments("Item", bodies, { keepId: true });
  }
  ui.notifications?.info(`Создана карманная звёздная система «${sysName}» (${bodies.length} тел).`);
  return actor;
}

/** Опубликовать карточку разведки / Особой территории Паутины в чат Foundry (единый стиль Reliquary). */
export async function postWebwayChatCard({ title, subtitle = "Паутина Древних", badges = [], lines = [], whisperGM = false }) {
  const badgesHtml = badges.length
    ? `<div class="wh-webway-badges">${badges.map(b => `<span class="wh-webway-badge">${esc(b)}</span>`).join("")}</div>`
    : "";
  const bodyHtml = lines.map(l => `<p class="wh-webway-line">${l}</p>`).join("");
  const html = `<div class="wh-roll-result wh-webway-card">
    <div class="roll-header" data-subtitle="${esc(subtitle)}">${esc(title)}</div>
    ${badgesHtml}
    ${bodyHtml ? `<div class="wh-webway-body">${bodyHtml}</div>` : ""}
  </div>`;
  const data = { content: html, speaker: { alias: "Атлас Паутины" } };
  if (whisperGM) {
    const gmIds = game.users?.filter?.(u => u.isGM).map(u => u.id) || [];
    if (gmIds.length) data.whisper = gmIds;
  }
  await ChatMessage.create(data);
}

/**
 * Открыть диалог «Генератор-Строитель узла / хаба Паутины» (Уровень 2).
 * Позволяет сгенерировать внутреннее 3D-измерение заново или достроить новый район к текущему.
 */
export function openDioramaGeneratorDialog({ node = null, currentData = null, onGenerated }) {
  const preset = inferDioramaPresetForNode(node);
  const initBiome = preset.biome || "aeldari_sanctum";
  const initLayout = preset.layout || "citadel_tiers";
  const initScale = preset.scale || "hub";
  const initBiomeObj = DIORAMA_BIOME_PRESETS[initBiome] || DIORAMA_BIOME_PRESETS.aeldari_sanctum;
  const initSeed = `dio-${Math.floor(10000 + Math.random() * 89999)}`;
  const hasExisting = Boolean(currentData?.nodes?.length);

  const strataChecks = COMMORRAGH_STRATA.map(s => `
    <label class="ww-chk">
      <input type="checkbox" class="ww-dio-stratum" value="${esc(s.id)}" checked/>
      <span><i class="ww-dot" style="background:${esc(s.color)}"></i> ${esc(s.short)} <small style="opacity:.7">(${s.elevationY})</small></span>
    </label>`).join("");

  const content = `<div class="ww-gen-dlg">
    <h4><i class="fa-solid fa-cubes"></i> Архитектура и планировка узла</h4>
    <div class="ww-gen-grid two">
      <label>Название измерения
        <input type="text" id="ww-dio-title" value="${esc(currentData?.title || preset.title || "Узел Паутины")}"/>
      </label>
      <label>Архитектурный биом
        <select id="ww-dio-biome">
          ${Object.values(DIORAMA_BIOME_PRESETS).map(b => `<option value="${esc(b.key)}" ${b.key === initBiome ? "selected" : ""}>${esc(b.label)}</option>`).join("")}
        </select>
      </label>
    </div>

    <div class="ww-gen-grid">
      <label>3D-планировка
        <select id="ww-dio-layout">
          ${Object.values(DIORAMA_LAYOUTS).map(l => `<option value="${esc(l.key)}" ${l.key === initLayout ? "selected" : ""}>${esc(l.label)}</option>`).join("")}
        </select>
      </label>
      <label>Масштаб застройки
        <select id="ww-dio-scale">
          ${Object.values(DIORAMA_SCALE_PRESETS).map(s => `<option value="${esc(s.key)}" ${s.key === initScale ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
        </select>
      </label>
      <label>Точное число (4–36)
        <input type="number" id="ww-dio-exact" min="4" max="36" step="1" value="${initScale === "outpost" ? 7 : (initScale === "citadel" ? 19 : 13)}" ${initScale === "custom" ? "" : "disabled"}/>
      </label>
    </div>

    <div class="ww-gen-grid">
      <label>Плотность мостов
        <select id="ww-dio-links">
          <option value="sparse">Редкие (изолированные)</option>
          <option value="balanced" selected>Сбалансированные</option>
          <option value="dense">Плотная сеть виадуков</option>
        </select>
      </label>
      <label>Базовая угроза (1–5)
        <select id="ww-dio-threat">
          ${[1, 2, 3, 4, 5].map(v => `<option value="${v}" ${v === (initBiome === "warp_breach" ? 5 : initBiome === "drukhari_subrealm" ? 4 : 3) ? "selected" : ""}>${"★".repeat(v)} (${v})</option>`).join("")}
        </select>
      </label>
      <label>Скрыто от игроков (ГМ, %)
        <input type="number" id="ww-dio-secret" min="0" max="50" step="5" value="10"/>
      </label>
    </div>

    <div class="ww-gen-grid two">
      <label>Зерно генерации (Seed)
        <div class="ww-seed-row">
          <input type="text" id="ww-dio-seed" value="${esc(initSeed)}"/>
          <button type="button" class="ww-sp-reroll" id="ww-dio-seed-btn" data-tooltip="Случайное зерно"><i class="fa-solid fa-dice"></i></button>
        </div>
      </label>
      <div class="ww-env-chks">
        <label class="ww-chk"><input type="checkbox" id="ww-dio-river" ${initBiomeObj.hasRiver ? "checked" : ""}/><span>Кислотная река внизу</span></label>
        <label class="ww-chk"><input type="checkbox" id="ww-dio-traffic" ${initBiomeObj.hasTraffic ? "checked" : ""}/><span>Воздушный трафик</span></label>
      </div>
    </div>

    <h4><i class="fa-solid fa-chess-rook"></i> Гарантированные постройки</h4>
    <div class="ww-chk-grid">
      <label class="ww-chk"><input type="checkbox" id="ww-dio-gate" checked/><span>Врата Паутины / Вход</span></label>
      <label class="ww-chk"><input type="checkbox" id="ww-dio-port" checked/><span>Космопорт / Причал</span></label>
      <label class="ww-chk"><input type="checkbox" id="ww-dio-land" checked/><span>Главная святыня / Арена</span></label>
      <label class="ww-chk"><input type="checkbox" id="ww-dio-sun" ${initScale !== "outpost" || initBiome === "drukhari_subrealm" ? "checked" : ""}/><span>Светило / Пленённое Солнце</span></label>
      <label class="ww-chk"><input type="checkbox" id="ww-dio-under" ${initBiome === "drukhari_subrealm" || initScale === "citadel" ? "checked" : ""}/><span>Ковен / Подбрюшье / Своды</span></label>
      <label class="ww-chk"><input type="checkbox" id="ww-dio-breach" ${initBiome === "warp_breach" || initBiome === "drukhari_subrealm" ? "checked" : ""}/><span>Разлом / Печать в Бездне</span></label>
    </div>

    <h4><i class="fa-solid fa-layer-group"></i> Активные вертикальные ярусы</h4>
    <div class="ww-chk-grid three">${strataChecks}</div>
  </div>`;

  const collectOpts = html => {
    const q = sel => html.querySelector(sel);
    const strata = [...html.querySelectorAll(".ww-dio-stratum:checked")].map(el => el.value);
    const biome = q("#ww-dio-biome")?.value || initBiome;
    const scale = q("#ww-dio-scale")?.value || initScale;
    const exactCount = Number(q("#ww-dio-exact")?.value) || 12;
    return {
      id: currentData?.id || node?.id || "diorama",
      title: q("#ww-dio-title")?.value?.trim() || preset.title,
      biome,
      layout: q("#ww-dio-layout")?.value || initLayout,
      scale,
      exactCount,
      seed: q("#ww-dio-seed")?.value?.trim() || initSeed,
      strata: strata.length ? strata : COMMORRAGH_STRATA.map(s => s.id),
      linkDensity: q("#ww-dio-links")?.value || "balanced",
      threatLevel: Number(q("#ww-dio-threat")?.value) || 3,
      gmSecretPct: Number(q("#ww-dio-secret")?.value) || 0,
      hasRiver: Boolean(q("#ww-dio-river")?.checked),
      hasTraffic: Boolean(q("#ww-dio-traffic")?.checked),
      ensureGate: Boolean(q("#ww-dio-gate")?.checked),
      ensurePort: Boolean(q("#ww-dio-port")?.checked),
      ensureLandmark: Boolean(q("#ww-dio-land")?.checked),
      ensureSun: Boolean(q("#ww-dio-sun")?.checked),
      ensureUnderbelly: Boolean(q("#ww-dio-under")?.checked),
      ensureBreach: Boolean(q("#ww-dio-breach")?.checked),
      sourceNode: node
    };
  };

  const buttons = {
    replace: {
      icon: '<i class="fa-solid fa-wand-magic-sparkles"></i>',
      label: hasExisting ? "Сгенерировать заново" : "Сгенерировать узел",
      callback: html => {
        const root = html?.[0] || html;
        const generated = generateDioramaLayout(collectOpts(root));
        onGenerated?.(generated, "replace");
      }
    }
  };
  if (hasExisting) {
    buttons.append = {
      icon: '<i class="fa-solid fa-layer-group"></i>',
      label: "Достроить район",
      callback: html => {
        const root = html?.[0] || html;
        const generated = generateDioramaLayout(collectOpts(root));
        onGenerated?.(generated, "append");
      }
    };
  }
  buttons.cancel = { icon: '<i class="fa-solid fa-times"></i>', label: "Отмена" };

  new WhDialog({
    title: "Генератор-Строитель узла / хаба Паутины",
    content,
    buttons,
    default: "replace",
    render: html => {
      const root = html?.[0] || html;
      const scaleSel = root.querySelector("#ww-dio-scale");
      const exactIn = root.querySelector("#ww-dio-exact");
      const biomeSel = root.querySelector("#ww-dio-biome");
      const layoutSel = root.querySelector("#ww-dio-layout");
      const riverChk = root.querySelector("#ww-dio-river");
      const trafficChk = root.querySelector("#ww-dio-traffic");
      const seedIn = root.querySelector("#ww-dio-seed");
      const seedBtn = root.querySelector("#ww-dio-seed-btn");
      scaleSel?.addEventListener("change", () => {
        const sk = scaleSel.value;
        if (exactIn) {
          exactIn.disabled = sk !== "custom";
          const def = DIORAMA_SCALE_PRESETS[sk];
          if (def && sk !== "custom") exactIn.value = String(Math.round((def.min + def.max) * 0.5));
        }
      });
      biomeSel?.addEventListener("change", () => {
        const b = DIORAMA_BIOME_PRESETS[biomeSel.value];
        if (!b) return;
        if (layoutSel && DIORAMA_LAYOUTS[b.defaultLayout]) layoutSel.value = b.defaultLayout;
        if (riverChk) riverChk.checked = Boolean(b.hasRiver);
        if (trafficChk) trafficChk.checked = Boolean(b.hasTraffic);
      });
      seedBtn?.addEventListener("click", () => {
        if (seedIn) seedIn.value = `dio-${Math.floor(10000 + Math.random() * 89999)}`;
      });
    }
  }, WW_DLG_OPT).render(true);
}
