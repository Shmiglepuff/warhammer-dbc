// module/apps/gm-console/encounter-builder.mjs
// Конструктор Столкновений ГМа (ApplicationV2):
//  • Живой каталог Бестиария (ленивый импорт bestiary-library.mjs) + НПС и Орды мира
//  • Чистая оценка баланса угрозы отряда (evaluateEncounterBalance)
//  • Чистая сетка расстановки токенов без наложения (buildEncounterSpawnCoords)
//  • Пресеты засад в мировой настройке gmcEncounterPresets
//  • Высадка на сцену в 1 клик + опциональное добавление в бой и бросок инициативы НПС.

import {
  GMC_TPL, safeImg, normName, compareRu, setting,
  makeAppBase, decorateApp, refuse, randomId, ensureGmcTemplates
} from "./util.mjs";
import { setWorldSetting } from "./sockets.mjs";
import { getPartyActors } from "./adapter.mjs";

const BaseApp = makeAppBase();
export const ENCOUNTER_BUILDER_ID = "wh-gmc-encounter-builder";
export const ENCOUNTER_PRESETS_SETTING = "gmcEncounterPresets";

const TIER_MULT = Object.freeze({ 1: 0.75, 2: 0.9, 3: 1.0, 4: 1.2, 5: 1.45, 6: 1.8 });

function estimateTier(wounds, stat, ap) {
  const score = wounds + stat * 0.4 + ap * 2;
  if (score >= 78) return 6;
  if (score >= 62) return 5;
  if (score >= 48) return 4;
  if (score >= 34) return 3;
  if (score >= 22) return 2;
  return 1;
}

function estimateKitAp(record) {
  let ap = Number(record?.system?.armor?.body ?? record?.system?.armor?.head) || 0;
  if (ap > 0) return ap;
  for (const k of record?.kit || []) {
    const inl = k?.inline;
    if (inl?.type === "trait") {
      const aAll = Number(inl.system?.effects?.armourAll) || 0;
      if (aAll > ap) ap = aAll;
    } else if (inl?.type === "armor") {
      const b = Number(inl.system?.body) || 0;
      if (b > ap) ap = b;
    } else if (k?.pack === "armor" && Array.isArray(k.q)) {
      const qTxt = k.q.join(" ").toLowerCase();
      if (/силов|power|индомитус|терминатор|аурамит/i.test(qTxt)) ap = Math.max(ap, 8);
      else if (/панцир|carapace|механикус|драконь/i.test(qTxt)) ap = Math.max(ap, 5);
      else if (/флак|flak/i.test(qTxt)) ap = Math.max(ap, 3);
      else if (/кожан|leather|роб/i.test(qTxt)) ap = Math.max(ap, 1);
    }
  }
  return ap;
}

function readActorArmor(actor) {
  const s = actor?.system || {};
  const direct = Number(s.armor?.body ?? s.armor?.head ?? s.absorption) || 0;
  if (direct > 0) return direct;
  let best = 0;
  for (const it of actor?.items || []) {
    if (it.type === "armor" && it.system?.equipped !== false) {
      best = Math.max(best, Number(it.system?.body) || 0);
    } else if (it.type === "trait" && it.system?.effects?.armourAll) {
      best = Math.max(best, Number(it.system.effects.armourAll) || 0);
    }
  }
  return best;
}

/**
 * Чистая оценка баланса столкновения отряда против списка противников/Орд (100% Node-тестируемая).
 * @param {Array<object>} partyActors
 * @param {Array<object>} encounterEntries
 * @returns {{ ratio:number, label:string, tone:string, partyScore:number, enemyScore:number, enemyCount:number, tip:string, partySize:number, avgWounds:number, avgStat:number, avgAp:number, barPct:number }}
 */
export function evaluateEncounterBalance(partyActors = [], encounterEntries = []) {
  const rawParty = Array.isArray(partyActors) ? partyActors.filter(Boolean) : [];
  const partyList = rawParty.length
    ? rawParty
    : [{ system: { wounds: { max: 14 }, characteristics: { ws: { total: 38 }, bs: { total: 38 } }, armor: { body: 4 } } }];

  let sumW = 0;
  let sumStat = 0;
  let sumAp = 0;
  let partyScoreRaw = 0;

  for (const a of partyList) {
    const s = a.system || {};
    const w = Math.max(1, Number(s.wounds?.max ?? s.wounds?.value) || 12);
    const ws = Number(s.characteristics?.ws?.total ?? s.characteristics?.ws?.base) || 35;
    const bs = Number(s.characteristics?.bs?.total ?? s.characteristics?.bs?.base) || 35;
    const primary = Math.max(ws, bs);
    const ap = readActorArmor(a);
    sumW += w;
    sumStat += primary;
    sumAp += ap;
    partyScoreRaw += w * 1.0 + primary * 0.45 + ap * 2.5;
  }

  const partySize = partyList.length;
  const partyScore = Math.max(1, Math.round(partyScoreRaw));
  const avgWounds = Math.round((sumW / partySize) * 10) / 10;
  const avgStat = Math.round(sumStat / partySize);
  const avgAp = Math.round((sumAp / partySize) * 10) / 10;

  const entries = Array.isArray(encounterEntries) ? encounterEntries.filter(Boolean) : [];
  let enemyScoreRaw = 0;
  let enemyCount = 0;

  for (const e of entries) {
    const count = Math.max(1, Math.round(Number(e.count ?? e.qty) || 1));
    const s = e.system || {};
    const isHorde = Boolean(e.isHorde || e.type === "horde");
    const ws = Number(e.ws ?? s.characteristics?.ws?.total ?? s.characteristics?.ws?.base) || 32;
    const bs = Number(e.bs ?? s.characteristics?.bs?.total ?? s.characteristics?.bs?.base) || 32;
    const primary = Number(e.combatStat) || Math.max(ws, bs);

    if (isHorde) {
      const mag = Math.max(10, Math.round(Number(e.magnitude ?? s.magnitude?.start ?? s.magnitude?.value) || 30));
      const abs = Math.max(0, Number(e.absorption ?? e.ap ?? s.absorption ?? s.armor?.body) || 4);
      const hordeScore = mag * 1.9 + primary * 0.65 + abs * 3.0;
      enemyScoreRaw += hordeScore * count;
      enemyCount += count;
    } else {
      const w = Math.max(1, Number(e.wounds ?? s.wounds?.max ?? s.wounds?.value) || 12);
      const ap = Math.max(0, Number(e.ap ?? e.armor ?? s.armor?.body ?? s.armor?.head) || 0);
      const tier = Math.max(1, Math.min(6, Math.round(Number(e.tier ?? e.threat) || estimateTier(w, primary, ap))));
      const mult = TIER_MULT[tier] || 1.0;
      const unitScore = (w * 1.0 + primary * 0.42 + ap * 2.2) * mult;
      enemyScoreRaw += unitScore * count;
      enemyCount += count;
    }
  }

  const enemyScore = Math.round(enemyScoreRaw);
  const ratio = enemyScore > 0 ? Math.round((enemyScore / partyScore) * 100) / 100 : 0;
  const barPct = Math.min(100, Math.round((ratio / 2.5) * 100));

  let label = "Лёгкая стычка";
  let tone = "ok";
  let tip = enemyCount === 0
    ? "Добавьте противников из Бестиария или актёров мира для оценки угрозы."
    : "Разминка для отряда — герои справятся без серьёзных потерь.";

  if (enemyCount > 0) {
    if (ratio < 0.65) {
      label = "Лёгкая стычка";
      tone = "ok";
      tip = "Разминка для отряда — герои справятся без серьёзных потерь.";
    } else if (ratio < 1.15) {
      label = "Равный бой";
      tone = "ok";
      tip = "Сбалансированное столкновение — тактика, укрытия и взаимодействие решат исход.";
    } else if (ratio < 1.65) {
      label = "Опасная засада";
      tone = "warn";
      tip = "Серьёзное испытание — вероятны тяжёлые ранения и трата Очков Судьбы.";
    } else if (ratio < 2.35) {
      label = "Смертельная угроза";
      tone = "danger";
      tip = "Высокий риск гибели героев — предусмотрите пути отхода или тактическое преимущество.";
    } else {
      label = "Экстерминатус";
      tone = "critical";
      tip = "Подавляющее превосходство врага — прямой бой почти гарантированно смертелен!";
    }
  }

  return {
    ratio, label, tone, partyScore, enemyScore, enemyCount, tip,
    partySize: rawParty.length, avgWounds, avgStat, avgAp, barPct
  };
}

/**
 * Чистая генерация координат расстановки токенов в строю вокруг центра сцены/токена,
 * чтобы ни один токен не накладывался на одну клетку (100% Node-тестируемая).
 */
export function buildEncounterSpawnCoords(centerX = 0, centerY = 0, gridSize = 100, count = 1) {
  const n = Math.max(0, Math.round(Number(count) || 0));
  if (n === 0) return [];
  const gs = Math.max(10, Number(gridSize) || 100);
  const cx = Number(centerX) || 0;
  const cy = Number(centerY) || 0;
  const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
  const rows = Math.max(1, Math.ceil(n / cols));
  const startX = Math.round((cx - ((cols - 1) * gs) / 2) / gs) * gs;
  const startY = Math.round((cy - ((rows - 1) * gs) / 2) / gs) * gs;

  const coords = [];
  for (let i = 0; i < n; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    coords.push({ x: startX + col * gs, y: startY + row * gs, col, row });
  }
  return coords;
}

function readAllPresets() {
  const raw = setting(ENCOUNTER_PRESETS_SETTING, null);
  const list = Array.isArray(raw?.list) ? raw.list : [];
  return globalThis.foundry?.utils?.deepClone ? globalThis.foundry.utils.deepClone(list) : structuredClone(list);
}

async function writeAllPresets(list) {
  if (!globalThis.game?.user?.isGM) return false;
  await setWorldSetting(ENCOUNTER_PRESETS_SETTING, { list });
  return true;
}

function mapLegacyPresetEntries(preset) {
  if (Array.isArray(preset?.entries) && preset.entries.length) {
    return preset.entries.map(e => ({ ...e }));
  }
  if (Array.isArray(preset?.roster)) {
    return preset.roster.map((r, i) => ({
      key: `legacy:${r.uuid || i}`,
      source: "world",
      uuid: r.uuid || "",
      actorId: String(r.uuid || "").replace(/^Actor\./, ""),
      name: r.name || "Противник",
      img: safeImg(r.img),
      count: Math.max(1, Number(r.qty) || 1),
      isHorde: false,
      magnitude: 30,
      wounds: Math.max(8, Number(r.power) || 14),
      ws: 35,
      bs: 35,
      ap: 3,
      tier: 3
    }));
  }
  return [];
}

export function openEncounterBuilder() {
  if (!globalThis.game?.user?.isGM) return refuse("Конструктор столкновений доступен только ГМу.");
  const app = globalThis.foundry?.applications?.instances?.get?.(ENCOUNTER_BUILDER_ID) ?? new EncounterBuilderApp();
  app.render({ force: true });
  return app;
}

export class EncounterBuilderApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: ENCOUNTER_BUILDER_ID,
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-encounter-builder"],
    window: { title: "Конструктор Столкновений — Warhammer DBC", icon: "fa-solid fa-swords", resizable: true },
    position: { width: 820, height: 680 },
    actions: {
      setSource: EncounterBuilderApp.#onSetSource,
      addEnemy: EncounterBuilderApp.#onAddEnemy,
      addHorde: EncounterBuilderApp.#onAddHorde,
      countDelta: EncounterBuilderApp.#onCountDelta,
      magDelta: EncounterBuilderApp.#onMagDelta,
      toggleHorde: EncounterBuilderApp.#onToggleHorde,
      removeEntry: EncounterBuilderApp.#onRemoveEntry,
      clearEntries: EncounterBuilderApp.#onClearEntries,
      savePreset: EncounterBuilderApp.#onSavePreset,
      loadPreset: EncounterBuilderApp.#onLoadPreset,
      deletePreset: EncounterBuilderApp.#onDeletePreset,
      deployScene: EncounterBuilderApp.#onDeployScene
    }
  };

  static PARTS = { main: { template: `${GMC_TPL}/encounter-builder.hbs` } };

  presetName = "Новая засада";
  query = "";
  sourceFilter = "all";
  addToCombat = true;
  entries = [];
  #libCache = null;
  #findTimer = null;
  #busy = false;

  async #loadLibrary() {
    if (this.#libCache) return this.#libCache;
    const mod = await import("../../constants/bestiary-library.mjs");
    const list = Array.isArray(mod?.BESTIARY_LIBRARY) ? mod.BESTIARY_LIBRARY : [];
    this.#libCache = list.map((rec, idx) => {
      const s = rec.system || {};
      const ws = Number(s.characteristics?.ws?.base ?? s.characteristics?.ws?.total) || 30;
      const bs = Number(s.characteristics?.bs?.base ?? s.characteristics?.bs?.total) || 30;
      const wounds = Math.max(1, Number(s.wounds?.max ?? s.wounds?.value) || 12);
      const ap = estimateKitAp(rec);
      const tier = Math.max(1, Math.min(6, Number(rec.threat) || estimateTier(wounds, Math.max(ws, bs), ap)));
      return {
        key: `lib:${idx}`,
        source: "library",
        libIndex: idx,
        rawRecord: rec,
        name: rec.name || `Боец #${idx + 1}`,
        faction: [rec.folderParent, rec.folder].filter(Boolean).join(" · ") || "Бестиарий",
        img: safeImg(rec.img),
        isHorde: rec.type === "horde",
        magnitude: Number(s.magnitude?.start) || 30,
        wounds, ws, bs, ap, tier
      };
    });
    return this.#libCache;
  }

  #readWorldCatalog() {
    const out = [];
    for (const a of globalThis.game?.actors?.contents || globalThis.game?.actors || []) {
      if (!a || a.hasPlayerOwner) continue;
      if (!["character", "daemon", "demonPrince", "horde"].includes(a.type)) continue;
      const s = a.system || {};
      const ws = Number(s.characteristics?.ws?.total ?? s.characteristics?.ws?.base) || 32;
      const bs = Number(s.characteristics?.bs?.total ?? s.characteristics?.bs?.base) || 32;
      const isHorde = a.type === "horde";
      const wounds = isHorde ? 12 : Math.max(1, Number(s.wounds?.max ?? s.wounds?.value) || 12);
      const ap = readActorArmor(a);
      const mag = isHorde ? Math.max(10, Number(s.magnitude?.start ?? s.magnitude?.value) || 30) : 30;
      const tier = estimateTier(wounds, Math.max(ws, bs), ap);
      out.push({
        key: `world:${a.id}`,
        source: "world",
        actorId: a.id,
        uuid: a.uuid,
        name: a.name,
        faction: isHorde ? `Мир · Орда (${mag})` : `Мир · ${a.folder?.name || "НПС"}`,
        img: safeImg(a.img),
        isHorde,
        magnitude: mag,
        wounds, ws, bs, ap, tier
      });
    }
    return out.sort((a, b) => compareRu(a.name, b.name));
  }

  async #allCatalog() {
    const [lib, world] = [await this.#loadLibrary(), this.#readWorldCatalog()];
    return [...world, ...lib];
  }

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/encounter-builder.hbs`]);
    const all = await this.#allCatalog();
    const q = normName(this.query);
    const filtered = all.filter(item => {
      if (this.sourceFilter === "world" && item.source !== "world") return false;
      if (this.sourceFilter === "library" && item.source !== "library") return false;
      if (this.sourceFilter === "horde" && !item.isHorde) return false;
      if (q && !normName(`${item.name} ${item.faction}`).includes(q)) return false;
      return true;
    }).slice(0, 75);

    const party = getPartyActors();
    const balance = evaluateEncounterBalance(party, this.entries);
    const presets = readAllPresets().map(p => {
      const list = Array.isArray(p.entries) ? p.entries : (Array.isArray(p.roster) ? p.roster : []);
      const total = list.reduce((s, r) => s + Math.max(1, Number(r.count ?? r.qty) || 1), 0);
      return { id: p.id, name: p.name, total };
    });

    return {
      presetName: this.presetName,
      query: this.query,
      sourceFilter: this.sourceFilter,
      isSrcAll: this.sourceFilter === "all",
      isSrcWorld: this.sourceFilter === "world",
      isSrcLibrary: this.sourceFilter === "library",
      isSrcHorde: this.sourceFilter === "horde",
      addToCombat: this.addToCombat,
      busy: this.#busy,
      balance,
      ratioText: balance.ratio.toFixed(2),
      partySummary: balance.partySize
        ? `Отряд: ${balance.partySize} гер. · ср. Раны ${balance.avgWounds} · стат ${balance.avgStat} · AP ${balance.avgAp}`
        : "Отряд пуст (используется эталон 1 героя)",
      entries: this.entries.map((e, idx) => ({ ...e, idx })),
      catalog: filtered,
      presets
    };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    const el = this.element;
    if (!el) return;
    decorateApp(el);

    el.querySelector("input[name='ebPresetName']")?.addEventListener("input", (ev) => {
      this.presetName = ev.currentTarget.value;
    });
    el.querySelector("input[name='ebCombat']")?.addEventListener("change", (ev) => {
      this.addToCombat = Boolean(ev.currentTarget.checked);
    });
    el.querySelector("input[name='ebFind']")?.addEventListener("input", (ev) => {
      this.query = ev.currentTarget.value;
      clearTimeout(this.#findTimer);
      this.#findTimer = setTimeout(() => {
        if (!this.rendered) return;
        Promise.resolve(this.render()).then(() => {
          const inp = this.element?.querySelector?.("input[name='ebFind']");
          if (inp) { inp.focus({ preventScroll: true }); inp.setSelectionRange?.(inp.value.length, inp.value.length); }
        });
      }, 170);
    });
  }

  _onClose(opts) {
    clearTimeout(this.#findTimer);
    this.#findTimer = null;
    return super._onClose?.(opts);
  }

  async close(opts) {
    clearTimeout(this.#findTimer);
    this.#findTimer = null;
    return super.close?.(opts);
  }

  #pushItem(hit, asHorde) {
    const isHorde = Boolean(asHorde || hit.isHorde);
    const existing = this.entries.find(e => e.key === hit.key && e.isHorde === isHorde);
    if (existing) {
      existing.count = Math.min(20, existing.count + 1);
    } else {
      this.entries.push({
        key: hit.key,
        source: hit.source,
        actorId: hit.actorId || "",
        uuid: hit.uuid || "",
        libIndex: hit.libIndex ?? -1,
        name: hit.name,
        img: hit.img,
        count: 1,
        isHorde,
        magnitude: hit.magnitude || 30,
        wounds: hit.wounds,
        ws: hit.ws,
        bs: hit.bs,
        ap: hit.ap,
        tier: hit.tier
      });
    }
    this.render();
  }

  static #onSetSource(_ev, target) {
    this.sourceFilter = target.dataset.src || "all";
    this.render();
  }

  static async #onAddEnemy(_ev, target) {
    const hit = (await this.#allCatalog()).find(c => c.key === target.dataset.key);
    if (hit) this.#pushItem(hit, false);
  }

  static async #onAddHorde(_ev, target) {
    const hit = (await this.#allCatalog()).find(c => c.key === target.dataset.key);
    if (hit) this.#pushItem(hit, true);
  }

  static #onCountDelta(_ev, target) {
    const row = this.entries[Number(target.dataset.idx)];
    if (!row) return;
    row.count = Math.max(1, Math.min(20, (Number(row.count) || 1) + (Number(target.dataset.delta) || 0)));
    this.render();
  }

  static #onMagDelta(_ev, target) {
    const row = this.entries[Number(target.dataset.idx)];
    if (!row) return;
    row.magnitude = Math.max(10, Math.min(100, (Number(row.magnitude) || 30) + (Number(target.dataset.delta) || 0)));
    this.render();
  }

  static #onToggleHorde(_ev, target) {
    const row = this.entries[Number(target.dataset.idx)];
    if (!row) return;
    row.isHorde = !row.isHorde;
    if (row.isHorde && !(row.magnitude >= 10)) row.magnitude = 30;
    this.render();
  }

  static #onRemoveEntry(_ev, target) {
    this.entries.splice(Number(target.dataset.idx), 1);
    this.render();
  }

  static #onClearEntries() {
    this.entries = [];
    this.render();
  }

  static async #onSavePreset() {
    if (!this.entries.length) return refuse("Добавьте противников перед сохранением засады.");
    const name = this.presetName.trim() || "Засада";
    const list = readAllPresets();
    const idx = list.findIndex(p => normName(p.name) === normName(name));
    const clonedEntries = this.entries.map(e => ({ ...e }));
    const preset = {
      id: idx >= 0 ? list[idx].id : randomId(8),
      name,
      kind: "builder",
      entries: clonedEntries,
      roster: clonedEntries.filter(e => e.uuid).map(e => ({
        uuid: e.uuid, name: e.name, img: e.img, power: e.wounds, qty: e.count, scale: "normal"
      }))
    };
    if (idx >= 0) list[idx] = preset;
    else list.unshift(preset);
    await writeAllPresets(list);
    globalThis.ui?.notifications?.info?.(`Засада «${name}» сохранена в пресетах мира.`);
    this.render();
  }

  static #onLoadPreset(_ev, target) {
    const hit = readAllPresets().find(p => p.id === target.dataset.id);
    if (!hit) return;
    this.presetName = hit.name || "Засада";
    this.entries = mapLegacyPresetEntries(hit);
    this.render();
  }

  static async #onDeletePreset(_ev, target) {
    const next = readAllPresets().filter(p => p.id !== target.dataset.id);
    await writeAllPresets(next);
    this.render();
  }

  static async #onDeployScene() {
    if (!globalThis.game?.user?.isGM) return refuse("Высаживать столкновение может только ГМ.");
    if (this.#busy) return;
    const scene = globalThis.canvas?.scene;
    if (!scene) return refuse("Откройте активную сцену для высадки токенов.");
    if (!this.entries.length) return refuse("Список столкновения пуст.");

    this.#busy = true;
    this.render();
    try {
      const lib = await this.#loadLibrary();
      const engine = await import("../bestiary-engine.mjs");
      let folder = globalThis.game.folders?.find?.(f => f.type === "Actor" && f.name === "Столкновения ГМа");

      const ensureFolderId = async () => {
        if (!folder) folder = await globalThis.Folder.create({ name: "Столкновения ГМа", type: "Actor" });
        return folder?.id || null;
      };

      const spawnJobs = [];
      for (const entry of this.entries) {
        let actor = null;
        if (entry.source === "world") {
          actor = (entry.actorId && globalThis.game.actors?.get?.(entry.actorId))
            || (entry.uuid ? await globalThis.fromUuid?.(entry.uuid) : null);
          if (actor && entry.isHorde && actor.type !== "horde") {
            const folderId = await ensureFolderId();
            const hordeRec = {
              id: `world:${actor.id}`, name: actor.name, faction: actor.folder?.name || "Мир",
              subfaction: "", role: "Орда", threat: entry.tier || 3, system: actor.system, kit: []
            };
            const created = await engine.createBestiaryHorde(hordeRec, { magnitude: entry.magnitude || 30, folder: folderId });
            actor = created.actor;
          }
        } else {
          const libHit = lib[entry.libIndex] || lib.find(x => normName(x.name) === normName(entry.name));
          if (!libHit?.rawRecord) continue;
          const wantName = entry.isHorde ? `Орда: ${libHit.name}` : libHit.name;
          const existing = globalThis.game.actors?.find?.(a =>
            a.name === wantName && (entry.isHorde ? a.type === "horde" : a.type !== "horde")
          );
          if (existing) {
            actor = existing;
          } else {
            const folderId = await ensureFolderId();
            const rec = {
              ...libHit.rawRecord,
              id: libHit.key,
              faction: libHit.rawRecord.folderParent || "Бестиарий",
              subfaction: libHit.rawRecord.folder || "",
              role: entry.isHorde ? "Орда" : "Боец",
              threat: entry.tier || libHit.tier || 3
            };
            const res = entry.isHorde
              ? await engine.createBestiaryHorde(rec, { magnitude: entry.magnitude || 30, folder: folderId })
              : await engine.createBestiaryActor(rec, { folder: folderId });
            actor = res.actor;
          }
        }
        if (!actor) continue;
        const cnt = Math.max(1, Math.min(20, Number(entry.count) || 1));
        for (let i = 0; i < cnt; i++) {
          spawnJobs.push({ actor, entry, index: i, total: cnt });
        }
      }

      if (!spawnJobs.length) return refuse("Не удалось подготовить актёров для высадки.");

      const gridSize = scene.grid?.size || globalThis.canvas?.grid?.size || 100;
      const controlled = globalThis.canvas?.tokens?.controlled?.[0];
      const fallbackCenter = engine.defaultSceneCenter?.() || {
        x: (scene.width || 2000) / 2,
        y: (scene.height || 2000) / 2
      };
      const centerX = controlled?.center?.x ?? fallbackCenter.x;
      const centerY = controlled?.center?.y ?? fallbackCenter.y;
      const coords = buildEncounterSpawnCoords(centerX, centerY, gridSize, spawnJobs.length);

      const tokenDocs = [];
      for (let i = 0; i < spawnJobs.length; i++) {
        const { actor, entry, index, total } = spawnJobs[i];
        const pt = coords[i];
        const td = (await actor.getTokenDocument({ x: pt.x, y: pt.y, actorLink: false })).toObject();
        td.name = total > 1 ? `${actor.name} (${index + 1})` : actor.name;
        if (entry.isHorde && actor.type === "horde" && entry.magnitude) {
          const mag = Math.max(10, Math.min(100, Number(entry.magnitude) || 30));
          td.delta = td.delta || {};
          globalThis.foundry?.utils?.setProperty?.(td.delta, "system.magnitude.start", mag);
          globalThis.foundry?.utils?.setProperty?.(td.delta, "system.magnitude.value", mag);
        }
        tokenDocs.push(td);
      }

      const created = await scene.createEmbeddedDocuments("Token", tokenDocs);
      if (this.addToCombat && created.length) {
        const combat = globalThis.game.combat ?? await globalThis.Combat.create({ scene: scene.id });
        const cData = created.map(td => ({ tokenId: td.id, sceneId: scene.id, actorId: td.actorId }));
        await combat.createEmbeddedDocuments("Combatant", cData);
        await combat.rollNPC?.();
        if (!combat.started) await combat.startCombat?.();
        globalThis.ui?.notifications?.info?.(
          `Столкновение «${this.presetName || "Засада"}»: высажено ${created.length} токенов и добавлено в бой!`
        );
      } else {
        globalThis.ui?.notifications?.info?.(
          `Столкновение «${this.presetName || "Засада"}»: высажено ${created.length} токенов на сцену.`
        );
      }
    } catch (err) {
      console.error("warhammer-dbc | EncounterBuilder deploy:", err);
      globalThis.ui?.notifications?.error?.(`Высадка столкновения: ${err?.message || err}`);
    } finally {
      this.#busy = false;
      if (this.rendered) this.render();
    }
  }
}
