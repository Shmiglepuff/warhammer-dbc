// module/apps/sector/sector-transfer-ui.mjs
// Диалоги экспорта/импорта Карты Сектора и Паутины между мирами Foundry VTT (7-темный Reliquary DialogV2).

import { esc } from "../../helpers/html.mjs";
import {
  NS, KEY, D, CB,
  rawEnvelope, atlasEntries, activeAtlasId, activeAtlasName,
  setActiveAtlas, fitViewRect, atlas
} from "./state-storage.mjs";
import {
  buildSectorTransferBundle,
  summarizeTransferBundle,
  parseSectorTransferPayload,
  planSectorImport,
  prepareSystemActorCreateData
} from "./sector-transfer.mjs";

function slugifyFileName(raw, fallback = "sector") {
  const clean = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яё_-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return clean || fallback;
}

function normNameKey(s) {
  return String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Сохранить JSON-пакет в файл на диске пользователя. */
export function downloadTransferJson(bundle, prefix = "sector") {
  const json = JSON.stringify(bundle, null, 2);
  const date = new Date().toISOString().slice(0, 10);
  const baseName = bundle.scope === "all"
    ? slugifyFileName(bundle.source?.worldTitle || "all-sectors", "all-sectors")
    : bundle.scope === "webway"
      ? `webway-${slugifyFileName(bundle.webwaySourceSectorName || prefix, "webway")}`
      : slugifyFileName(bundle.sectors?.[0]?.meta?.name || prefix, "sector");
  const filename = `wh-dbc-${baseName}-${date}.json`;

  if (typeof globalThis.saveDataToFile === "function") {
    globalThis.saveDataToFile(json, "application/json", filename);
    return { filename, bytes: json.length };
  }
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { filename, bytes: json.length };
}

/** Создать или найти иерархию папок для Actor в целевом мире. */
async function ensureActorFolderPath(folderPath, folderCache) {
  if (!Array.isArray(folderPath) || !folderPath.length) return null;
  let parentId = null;
  for (const rawName of folderPath) {
    const name = String(rawName || "").trim();
    if (!name) continue;
    const cacheKey = `${parentId || ""}|${normNameKey(name)}`;
    if (folderCache.has(cacheKey)) {
      parentId = folderCache.get(cacheKey);
      continue;
    }
    const existing = game.folders?.find?.(f =>
      f.type === "Actor"
      && normNameKey(f.name) === normNameKey(name)
      && (f.folder?.id || null) === parentId
    );
    if (existing) {
      folderCache.set(cacheKey, existing.id);
      parentId = existing.id;
      continue;
    }
    const created = await Folder.create({ name, type: "Actor", folder: parentId });
    const cid = created?.id || null;
    if (cid) folderCache.set(cacheKey, cid);
    parentId = cid;
  }
  return parentId;
}

/** Привязать небесные тела существующего актёра к `bodyIdMap` по имени и типу. */
function mapBodiesFromExistingActor(oldSysId, sourceBodies, targetActor, bodyIdMap) {
  if (!targetActor || !Array.isArray(sourceBodies)) return;
  const targetBodies = (targetActor.items?.contents ?? [...(targetActor.items || [])])
    .filter(i => i.type === "celestialBody");
  const used = new Set(targetBodies.filter(tb => sourceBodies.some(sb =>
    bodyIdMap.get(`${oldSysId}:${sb.oldId}`) === tb.id)).map(tb => tb.id));
  // Parents may appear after their moons in the source collection.
  let pending = sourceBodies.filter(b => b.oldId && !bodyIdMap.has(`${oldSysId}:${b.oldId}`));
  while (pending.length) {
    const deferred = [];
    for (const sb of pending) {
      const parent = sb.parentId && bodyIdMap.get(`${oldSysId}:${sb.parentId}`);
      if (sb.parentId && !parent) { deferred.push(sb); continue; }
      const candidates = targetBodies.filter(tb => !used.has(tb.id)
        && (!parent || tb.system?.parentId === parent)
        && (!sb.bodyType || String(tb.system?.bodyType || "") === sb.bodyType));
      const names = candidates.filter(tb => normNameKey(tb.name) === normNameKey(sb.name));
      const exact = candidates.find(tb => tb.id === sb.oldId) || (names.length === 1 ? names[0] : null);
      if (!exact) {
        if (names.length > 1) ui.notifications?.warn?.("Неоднозначная орбита «" + sb.name + "». Выберите её после импорта.");
        continue;
      }
      used.add(exact.id);
      bodyIdMap.set(`${oldSysId}:${sb.oldId}`, exact.id);
      if (!bodyIdMap.has(sb.oldId)) bodyIdMap.set(sb.oldId, exact.id);
    }
    if (deferred.length === pending.length) break;
    pending = deferred;
  }
}

/** После создания нового актёра проверить все `_id` и при необходимости починить `parentId` спутников/планет. */
async function mapAndRepairCreatedBodies(oldSysId, sourceBodies, createdActor, bodyIdMap) {
  if (!createdActor || !Array.isArray(sourceBodies) || !sourceBodies.length) return;
  const createdItems = (createdActor.items?.contents ?? [...(createdActor.items || [])])
    .filter(i => i.type === "celestialBody");
  const preparedToActual = new Map();
  const usedActual = new Set();

  for (const sb of sourceBodies) {
    const match = createdItems.find(ci => ci.id === sb.preparedId && !usedActual.has(ci.id))
      || (createdItems[sb.idx] && !usedActual.has(createdItems[sb.idx].id) && normNameKey(createdItems[sb.idx].name) === normNameKey(sb.name) ? createdItems[sb.idx] : null)
      || createdItems.find(ci => normNameKey(ci.name) === normNameKey(sb.name) && String(ci.system?.bodyType || "") === sb.bodyType && !usedActual.has(ci.id))
      || createdItems.find(ci => normNameKey(ci.name) === normNameKey(sb.name) && !usedActual.has(ci.id));
    if (!match) continue;
    usedActual.add(match.id);
    preparedToActual.set(sb.preparedId, match.id);
    if (sb.oldId) {
      bodyIdMap.set(`${oldSysId}:${sb.oldId}`, match.id);
      if (!bodyIdMap.has(sb.oldId)) bodyIdMap.set(sb.oldId, match.id);
    }
  }

  // Если Foundry переназначил хотя бы один embedded `_id`, перепривяжем `system.parentId`
  const patches = [];
  for (const ci of createdItems) {
    const pid = String(ci.system?.parentId || "");
    if (pid && preparedToActual.has(pid) && preparedToActual.get(pid) !== pid) {
      patches.push({ _id: ci.id, "system.parentId": preparedToActual.get(pid) });
    }
  }
  if (patches.length && typeof createdActor.updateEmbeddedDocuments === "function") {
    await createdActor.updateEmbeddedDocuments("Item", patches);
  }
}

/**
 * Применить распарсенный пакет переноса к текущему миру Foundry VTT (только ГМ).
 * Создаёт/связывает актёры `starSystem`, перепривязывает ID, сохраняет `sectorAtlas` и обновляет карту/Паутину.
 */
export async function importSectorTransferIntoWorld(bundle, {
  mode = "add",
  includeWebway = true,
  webwayMode = "replace",
  actorPolicy = "reuse-by-name",
  targetAtlasId = "",
  onAfterImport = null
} = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Импорт карты сектора и Паутины доступен только Мастеру.");
    return null;
  }

  const systemIdMap = new Map();
  const bodyIdMap = new Map();
  const shipIdMap = new Map();

  const existingSystems = (game.actors?.contents ?? [...(game.actors || [])])
    .filter(a => a.type === "starSystem");
  const existingShips = (game.actors?.contents ?? [...(game.actors || [])])
    .filter(a => a.type === "ship");

  const findExistingSystem = (snap) => {
    const targetName = normNameKey(snap?.name);
    if (!targetName) return null;
    const region = normNameKey(snap?.system?.region);
    return existingSystems.find(a => normNameKey(a.name) === targetName && region && normNameKey(a.system?.region) === region)
      || existingSystems.find(a => normNameKey(a.name) === targetName)
      || null;
  };

  let createdSystemsCount = 0;
  let reusedSystemsCount = 0;
  const folderCache = new Map();
  const createQueue = [];

  for (const snap of (bundle.systems || [])) {
    if (!snap?.sourceId) continue;
    const existing = actorPolicy !== "create-all" ? findExistingSystem(snap) : null;
    if (existing) {
      systemIdMap.set(snap.sourceId, existing.id);
      const bodies = (snap.items || []).map((it, idx) => ({
        oldId: String(it._id || ""),
        name: String(it.name || ""),
        bodyType: String(it.system?.bodyType || ""),
        parentId: String(it.system?.parentId || ""),
        idx
      }));
      mapBodiesFromExistingActor(snap.sourceId, bodies, existing, bodyIdMap);
      reusedSystemsCount++;
      continue;
    }
    if (actorPolicy === "link-only") continue;
    const folderId = await ensureActorFolderPath(snap.folderPath, folderCache);
    const prepared = prepareSystemActorCreateData(snap, { folderId });
    createQueue.push(prepared);
  }

  if (createQueue.length) {
    let createdDocs;
    try {
      createdDocs = await Actor.createDocuments(
        createQueue.map(q => q.actorData),
        { keepEmbeddedIds: true }
      );
    } catch (err) {
      console.warn("warhammer-dbc | sector transfer keepEmbeddedIds fallback:", err);
      createdDocs = await Actor.createDocuments(
        createQueue.map(q => ({
          ...q.actorData,
          items: (q.actorData.items || []).map(({ _id, ...rest }) => rest)
        }))
      );
    }
    const usedCreated = new Set();
    for (let i = 0; i < createQueue.length; i++) {
      const q = createQueue[i];
      const targetNm = normNameKey(q.actorData?.name);
      const targetReg = normNameKey(q.actorData?.system?.region);
      const doc = createdDocs.find(d => d && !usedCreated.has(d.id) && normNameKey(d.name) === targetNm && targetReg && normNameKey(d.system?.region) === targetReg)
        || createdDocs.find(d => d && !usedCreated.has(d.id) && normNameKey(d.name) === targetNm)
        || (createdDocs[i] && !usedCreated.has(createdDocs[i].id) ? createdDocs[i] : null);
      if (!doc) continue;
      usedCreated.add(doc.id);
      systemIdMap.set(q.sourceId, doc.id);
      existingSystems.push(doc);
      createdSystemsCount++;
      await mapAndRepairCreatedBodies(q.sourceId, q.sourceBodies, doc, bodyIdMap);
    }
  }

  // Автосвязывание по nameIndex для систем/тел, не упакованных как актёры (например, пакет «только Паутина»)
  for (const [oldSysId, sysName] of Object.entries(bundle.nameIndex?.systems || {})) {
    if (systemIdMap.has(oldSysId)) continue;
    const match = existingSystems.find(a => normNameKey(a.name) === normNameKey(sysName));
    if (match) {
      systemIdMap.set(oldSysId, match.id);
      reusedSystemsCount++;
    }
  }
  const indexedBodies = new Map();
  for (const [oldId, info] of Object.entries(bundle.nameIndex?.bodies || {})) {
    if (!info?.systemId) continue;
    if (!indexedBodies.has(info.systemId)) indexedBodies.set(info.systemId, []);
    indexedBodies.get(info.systemId).push({ oldId, ...info });
  }
  for (const [sourceId, bodies] of indexedBodies) {
    const mapped = systemIdMap.get(sourceId);
    const actor = game.actors?.get?.(mapped) || existingSystems.find(a => a.id === mapped);
    if (actor) mapBodiesFromExistingActor(sourceId, bodies, actor, bodyIdMap);
  }

  // Привязка кораблей по имени (если сохранены в пакете и есть в целевом мире)
  for (const [oldShipId, shipName] of Object.entries(bundle.nameIndex?.ships || {})) {
    const match = existingShips.find(sh => normNameKey(sh.name) === normNameKey(shipName));
    if (match) shipIdMap.set(oldShipId, match.id);
  }

  const curEnv = rawEnvelope();
  const resolvedTarget = targetAtlasId || activeAtlasId();
  const plan = planSectorImport(curEnv, bundle, {
    mode: bundle.scope === "webway" ? "webway-only" : mode,
    targetAtlasId: resolvedTarget,
    includeWebway,
    webwayMode,
    systemIdMap,
    bodyIdMap,
    shipIdMap,
    clearDeadLinks: true
  });

  await game.settings.set(NS, KEY, plan.envelope);

  // Дополнить справочник субсекторов мира
  if (Array.isArray(bundle.regions) && bundle.regions.length && bundle.scope !== "webway" && mode !== "webway-only") {
    try {
      const prevRegs = Array.isArray(game.settings.get(NS, "regions")) ? game.settings.get(NS, "regions") : [];
      const nextRegs = [...new Set([
        ...prevRegs.map(x => String(x || "").trim()),
        ...bundle.regions.map(x => String(x || "").trim())
      ].filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru"));
      await game.settings.set(NS, "regions", nextRegs);
    } catch (err) {
      console.warn("warhammer-dbc | sector transfer regions sync:", err);
    }
  }

  if (mode === "replace-all" && bundle.scope !== "webway") {
    const priName = plan.envelope?._primaryMeta?.name;
    if (priName) {
      try { await game.settings.set(NS, "defaultSector", priName); } catch { /* ignore */ }
    }
  }

  if (plan.importedIds.length) {
    setActiveAtlas(plan.activeId);
    D.view = fitViewRect(atlas());
  }

  if (typeof onAfterImport === "function") {
    await onAfterImport(plan);
  }
  CB.refresh();

  const summary = summarizeTransferBundle(bundle);
  const parts = [];
  if (plan.importedIds.length) parts.push(`секторов: ${plan.importedIds.length}`);
  if (createdSystemsCount) parts.push(`создано систем: ${createdSystemsCount}`);
  if (reusedSystemsCount) parts.push(`связано существующих систем: ${reusedSystemsCount}`);
  if (plan.importedWebway && summary.webwayNodeCount) {
    parts.push(`Паутина: ${summary.webwayNodeCount} узл., ${summary.webwayEdgeCount} корид.${summary.dioramaCount ? `, ${summary.dioramaCount} 3D-диорам` : ""}`);
  }
  ui.notifications?.info(`Перенос завершён (${parts.join(" · ") || "данные обновлены"}).`);
  return { ...plan, createdSystemsCount, reusedSystemsCount };
}

function renderStatsGrid(sum, extraSizeKb = null) {
  const scopeLabel = sum.scope === "all"
    ? "Весь атлас мира"
    : sum.scope === "webway"
      ? "Только Паутина"
      : "Сектор + Паутина";
  return `<div class="sx-xfer-stats">
    <div><small>Состав</small><b>${esc(scopeLabel)}</b></div>
    ${sum.scope !== "webway" ? `<div><small>Секторов</small><b>${sum.sectorCount}</b></div>` : ""}
    <div><small>Звёздных систем</small><b>${sum.systemCount}</b></div>
    <div><small>Небесных тел</small><b>${sum.bodyCount}</b></div>
    <div><small>Узлов Паутины</small><b>${sum.webwayNodeCount}</b></div>
    <div><small>Коридоров</small><b>${sum.webwayEdgeCount}</b></div>
    ${sum.dioramaCount ? `<div><small>3D-диорам</small><b>${sum.dioramaCount}</b></div>` : ""}
    ${extraSizeKb != null ? `<div><small>Размер JSON</small><b>~${extraSizeKb} КБ</b></div>` : ""}
  </div>`;
}

/** Открыть диалог экспорта Карты Сектора и/или Паутины в переносимый JSON. */
export async function openSectorExportDialog({ defaultScope = "active" } = {}) {
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (!DialogV2) return null;

  const entries = atlasEntries({ isGM: true });
  const curName = activeAtlasName();
  const initScope = (defaultScope === "all" || defaultScope === "webway") ? defaultScope : "active";

  const buildFromForm = (root) => {
    const scope = root?.querySelector('select[name="scope"]')?.value || initScope;
    const includeWebway = scope === "webway" ? true : Boolean(root?.querySelector('input[name="includeWebway"]')?.checked ?? true);
    const includeSystems = Boolean(root?.querySelector('input[name="includeSystems"]')?.checked ?? true);
    const includeShips = scope === "webway" ? false : Boolean(root?.querySelector('input[name="includeShips"]')?.checked ?? false);
    const regions = (() => {
      try { return game.settings.get(NS, "regions") || []; } catch { return []; }
    })();
    return buildSectorTransferBundle({
      envelope: rawEnvelope(),
      activeId: activeAtlasId(),
      actors: game.actors?.contents ?? [],
      folders: game.folders?.contents ?? [],
      scope,
      includeWebway,
      includeSystems,
      includeShips,
      regions,
      systemVersion: game.system?.version || "",
      worldTitle: game.world?.title || ""
    });
  };

  const content = `<div class="sx-dlg sx-xfer-body">
    <p class="sx-dlg-hint">Выгружает переносимый JSON-файл, который можно импортировать в любой другой мир Foundry VTT: сохраняются контуры секторов, субсекторы, зоны, маршруты, эпохи, хроника, вся Паутина (с 3D-диорамами) и актёры звёздных систем со всеми планетами, лунами и станциями.</p>
    <label>Что выгрузить
      <select name="scope">
        <option value="active" ${initScope === "active" ? "selected" : ""}>Текущий сектор («${esc(curName)}») + Паутина</option>
        <option value="all" ${initScope === "all" ? "selected" : ""}>Все секторы мира (${entries.length}) + все Паутины</option>
        <option value="webway" ${initScope === "webway" ? "selected" : ""}>Только Паутина сектора «${esc(curName)}»</option>
      </select>
    </label>
    <div class="sx-xfer-checks">
      <label class="sx-dlg-check sx-xfer-opt-ww"><input type="checkbox" name="includeWebway" checked/> Включить Паутину и её 3D-диорамы</label>
      <label class="sx-dlg-check"><input type="checkbox" name="includeSystems" checked/> Включить актёры звёздных систем (планеты, луны, станции, папки)</label>
      <label class="sx-dlg-check sx-xfer-opt-ships"><input type="checkbox" name="includeShips"/> Сохранить позиции кораблей (привяжутся по имени в целевом мире)</label>
    </div>
    <div class="sx-xfer-preview"></div>
  </div>`;

  let latestBundle = null;

  const choice = await DialogV2.wait({
    classes: ["warhammer-dbc", "wh-dialog", "wh-sx-dlg", "sx-xfer-dlg"],
    window: { title: "Экспорт карты сектора и Паутины", icon: "fa-solid fa-file-export" },
    position: { width: 540 },
    content,
    render: (_ev, dialog) => {
      const root = dialog?.element ?? dialog;
      const scopeEl = root?.querySelector('select[name="scope"]');
      const wwRow = root?.querySelector(".sx-xfer-opt-ww");
      const shRow = root?.querySelector(".sx-xfer-opt-ships");
      const prev = root?.querySelector(".sx-xfer-preview");
      const sync = () => {
        const sc = scopeEl?.value || initScope;
        if (wwRow) wwRow.style.display = sc === "webway" ? "none" : "";
        if (shRow) shRow.style.display = sc === "webway" ? "none" : "";
        latestBundle = buildFromForm(root);
        const sum = summarizeTransferBundle(latestBundle);
        const kb = Math.max(1, Math.round(JSON.stringify(latestBundle).length / 1024));
        if (prev) prev.innerHTML = renderStatsGrid(sum, kb);
      };
      root?.querySelectorAll('select, input[type="checkbox"]').forEach(el => el.addEventListener("change", sync));
      sync();
    },
    buttons: [
      {
        action: "download",
        label: "Скачать JSON",
        icon: "fa-solid fa-download",
        default: true,
        callback: (_ev, btn) => ({ action: "download", bundle: btn?.form ? buildFromForm(btn.form) : latestBundle })
      },
      {
        action: "copy",
        label: "Копировать JSON",
        icon: "fa-solid fa-copy",
        callback: (_ev, btn) => ({ action: "copy", bundle: btn?.form ? buildFromForm(btn.form) : latestBundle })
      },
      {
        action: "cancel",
        label: "Закрыть",
        icon: "fa-solid fa-xmark",
        callback: () => null
      }
    ],
    rejectClose: false
  }).catch(() => null);

  if (!choice || !choice.bundle) return null;
  if (choice.action === "download") {
    const { filename } = downloadTransferJson(choice.bundle, curName);
    ui.notifications?.info(`Файл экспорта сохранён: ${filename}`);
    return choice.bundle;
  }
  if (choice.action === "copy") {
    try {
      await navigator.clipboard.writeText(JSON.stringify(choice.bundle, null, 2));
      ui.notifications?.info("JSON карты скопирован в буфер обмена.");
    } catch {
      const { filename } = downloadTransferJson(choice.bundle, curName);
      ui.notifications?.warn(`Буфер обмена недоступен — сохранён файл ${filename}.`);
    }
    return choice.bundle;
  }
  return null;
}

/** Открыть диалог импорта Карты Сектора и/или Паутины из JSON в текущий мир (только ГМ). */
export async function openSectorImportDialog({ defaultTarget = "sector", onAfterImport = null } = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Импорт доступен только Мастеру.");
    return null;
  }
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (!DialogV2) return null;

  const curName = activeAtlasName();
  const isWebwayEntry = defaultTarget === "webway";

  const content = `<div class="sx-dlg sx-xfer-body">
    <p class="sx-dlg-hint">Выберите файл <b>.json</b>, выгруженный из другого мира, или вставьте JSON ниже. Все ID систем, планет и врат Паутины перепривяжутся автоматически.</p>
    <label class="sx-xfer-file-row">Файл пакета переноса (.json)
      <input type="file" name="file" accept=".json,application/json" class="sx-xfer-file"/>
    </label>
    <details class="sx-xfer-paste-box">
      <summary>Или вставить JSON текстом…</summary>
      <textarea name="rawJson" rows="4" class="sx-xfer-textarea" placeholder='{"format":"warhammer-dbc.sector-transfer", ...}'></textarea>
    </details>
    <div class="sx-xfer-preview"><p class="sx-dlg-hint">Файл ещё не загружен.</p></div>
    <div class="sx-xfer-opts" style="display:none">
      <label class="sx-xfer-row-mode">Куда импортировать секторы
        <select name="mode">
          <option value="add" ${!isWebwayEntry ? "selected" : ""}>Добавить как новый сектор (текущие сохранятся)</option>
          <option value="replace-active">Заменить текущий активный сектор («${esc(curName)}»)</option>
          <option value="replace-all">Заменить ВСЕ секторы мира</option>
          <option value="webway-only" ${isWebwayEntry ? "selected" : ""}>Взять из файла только Паутину → в «${esc(curName)}»</option>
        </select>
      </label>
      <label class="sx-xfer-row-wwmode" style="display:none">Режим импорта Паутины в «${esc(curName)}»
        <select name="webwayMode">
          <option value="replace" selected>Заменить Паутину текущего сектора</option>
          <option value="merge">Слить (объединить) с текущей Паутиной</option>
        </select>
      </label>
      <label class="sx-xfer-row-actors">Актёры звёздных систем
        <select name="actorPolicy">
          <option value="reuse-by-name" selected>Связать совпавшие по имени, остальные создать</option>
          <option value="create-all">Создать новые копии всех систем из файла</option>
          <option value="link-only">Не создавать актёры (только привязать к существующим)</option>
        </select>
      </label>
      <label class="sx-dlg-check sx-xfer-row-incww"><input type="checkbox" name="includeWebway" checked/> Импортировать Паутину и 3D-диорамы из пакета</label>
    </div>
  </div>`;

  let parsedBundle = null;

  const choice = await DialogV2.wait({
    classes: ["warhammer-dbc", "wh-dialog", "wh-sx-dlg", "sx-xfer-dlg"],
    window: { title: isWebwayEntry ? "Импорт Паутины из другого мира" : "Импорт карты сектора и Паутины", icon: "fa-solid fa-file-import" },
    position: { width: 560 },
    content,
    render: (_ev, dialog) => {
      const root = dialog?.element ?? dialog;
      const fileIn = root?.querySelector(".sx-xfer-file");
      const textIn = root?.querySelector(".sx-xfer-textarea");
      const prev = root?.querySelector(".sx-xfer-preview");
      const optsWrap = root?.querySelector(".sx-xfer-opts");
      const modeSel = root?.querySelector('select[name="mode"]');
      const modeRow = root?.querySelector(".sx-xfer-row-mode");
      const wwModeRow = root?.querySelector(".sx-xfer-row-wwmode");
      const incWwRow = root?.querySelector(".sx-xfer-row-incww");
      const importBtn = root?.querySelector('button[data-action="import"]');
      if (importBtn) importBtn.disabled = true;

      const syncOptionVisibility = () => {
        if (!parsedBundle || !optsWrap) return;
        const isWwOnly = parsedBundle.scope === "webway" || modeSel?.value === "webway-only";
        if (modeRow) modeRow.style.display = parsedBundle.scope === "webway" ? "none" : "";
        if (wwModeRow) wwModeRow.style.display = isWwOnly ? "" : "none";
        if (incWwRow) incWwRow.style.display = isWwOnly ? "none" : "";
      };

      const applyRawText = (txt) => {
        const res = parseSectorTransferPayload(txt);
        if (!res.ok) {
          parsedBundle = null;
          if (optsWrap) optsWrap.style.display = "none";
          if (importBtn) importBtn.disabled = true;
          if (prev) prev.innerHTML = `<div class="sx-xfer-err"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(res.error)}</div>`;
          return;
        }
        parsedBundle = res.bundle;
        const sum = res.summary;
        const srcLine = [sum.worldTitle ? `Мир: ${sum.worldTitle}` : "", sum.exportedAt ? sum.exportedAt.slice(0, 10) : ""].filter(Boolean).join(" · ");
        const namesLine = sum.sectorNames.length ? `<div class="sx-xfer-names">Секторы: <b>${esc(sum.sectorNames.join(", "))}</b></div>` : "";
        if (prev) {
          prev.innerHTML = `${renderStatsGrid(sum)}${namesLine}${srcLine ? `<div class="sx-xfer-meta">${esc(srcLine)}</div>` : ""}`;
        }
        if (optsWrap) optsWrap.style.display = "";
        if (modeSel && parsedBundle.scope !== "webway") {
          const hasWw = sum.webwayNodeCount > 0 || sum.webwayEdgeCount > 0 || sum.dioramaCount > 0;
          const wwOpt = modeSel.querySelector('option[value="webway-only"]');
          if (wwOpt) wwOpt.disabled = !hasWw;
          if (isWebwayEntry && hasWw) modeSel.value = "webway-only";
          else if (modeSel.value === "webway-only" && !hasWw) modeSel.value = "add";
        }
        syncOptionVisibility();
        if (importBtn) importBtn.disabled = false;
      };

      fileIn?.addEventListener("change", async () => {
        const f = fileIn.files?.[0];
        if (!f) return;
        try {
          const text = await f.text();
          if (textIn) textIn.value = "";
          applyRawText(text);
        } catch (err) {
          applyRawText("");
          if (prev) prev.innerHTML = `<div class="sx-xfer-err">Не удалось прочитать файл: ${esc(err.message)}</div>`;
        }
      });

      let timer = null;
      textIn?.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (textIn.value.trim()) applyRawText(textIn.value);
        }, 180);
      });

      modeSel?.addEventListener("change", syncOptionVisibility);
    },
    buttons: [
      {
        action: "import",
        label: "Импортировать",
        icon: "fa-solid fa-file-import",
        default: true,
        callback: (_ev, btn) => {
          if (!parsedBundle) return null;
          const els = btn?.form?.elements;
          return {
            bundle: parsedBundle,
            mode: els?.mode?.value || "add",
            webwayMode: els?.webwayMode?.value || "replace",
            actorPolicy: els?.actorPolicy?.value || "reuse-by-name",
            includeWebway: Boolean(els?.includeWebway?.checked ?? true)
          };
        }
      },
      {
        action: "cancel",
        label: "Отмена",
        icon: "fa-solid fa-xmark",
        callback: () => null
      }
    ],
    rejectClose: false
  }).catch(() => null);

  if (!choice?.bundle) return null;
  return importSectorTransferIntoWorld(choice.bundle, {
    mode: choice.mode,
    webwayMode: choice.webwayMode,
    actorPolicy: choice.actorPolicy,
    includeWebway: choice.includeWebway,
    onAfterImport
  });
}
