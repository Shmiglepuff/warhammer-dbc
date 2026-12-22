// module/apps/gm-console/encounter-director.mjs
// Конструктор Столкновений и Волн Подкреплений Warhammer 40k:
//  • Каталог из warhammer-dbc.bestiary (265+), warhammer-dbc.vehicles (40+) и актёров мира
//  • Оценка баланса угрозы против текущей партии
//  • 5 режимов масштабирования на лету + сетка спавна токенов + авто-вход в бой
//  • Сохранённые пресеты волн (gmcEncounterPresets), вызываемые из [[/wave ...]], Тревоги и Хаба кампании!

import {
  SYS, GMC_TPL, safeImg, normName, compareRu, setting, makeAppBase, decorateApp, refuse, randomId, ensureGmcTemplates
} from "./util.mjs";
import { setWorldSetting } from "./sockets.mjs";
import { getPartyActors } from "./adapter.mjs";

const BaseApp = makeAppBase();
export const ENCOUNTER_PRESETS_SETTING = "gmcEncounterPresets";

export const ENCOUNTER_SCALES_40K = Object.freeze({
  minion:  { label: "Массовка (×0.5 ран)",  hpMult: 0.5,  statDelta: -5, armorDelta: -1, threatMult: 0.55 },
  wounded: { label: "Раненый (60% ран)",    hpMult: 1.0,  startPct: 0.6, statDelta: 0, armorDelta: 0, threatMult: 0.75 },
  normal:  { label: "Стандарт",             hpMult: 1.0,  statDelta: 0,  armorDelta: 0, threatMult: 1.0 },
  veteran: { label: "Ветеран (+30%, +10)",  hpMult: 1.3,  statDelta: 10, armorDelta: 2, threatMult: 1.45 },
  boss:    { label: "Босс (+75%, +15)",     hpMult: 1.75, statDelta: 15, armorDelta: 4, threatMult: 2.1 }
});

/** Оценка угрозы волны против текущей партии (100% Node-тестируемая). */
export function evaluateEncounterThreat(roster = [], party = []) {
  const partyList = party.length ? party : [{ system: { wounds: { max: 14 }, armor: { body: 4 } } }];
  const partyPower = Math.round(partyList.reduce((sum, a) => {
    const w = Number(a.system?.wounds?.max) || 12;
    const ap = Number(a.system?.armor?.body) || 3;
    return sum + w + ap * 1.5;
  }, 0));

  let score = 0;
  for (const row of roster) {
    const sc = ENCOUNTER_SCALES_40K[row.scale] || ENCOUNTER_SCALES_40K.normal;
    const base = Number(row.power) || 16;
    score += base * sc.threatMult * Math.max(1, Number(row.qty) || 1);
  }
  score = Math.round(score);
  const ratio = partyPower > 0 ? score / partyPower : 1;
  if (score === 0) return { score: 0, partyPower, label: "Пусто", tone: "ok" };
  if (ratio < 0.65) return { score, partyPower, label: "Лёгкая", tone: "ok" };
  if (ratio < 1.15) return { score, partyPower, label: "Сбалансированная", tone: "ok" };
  if (ratio < 1.65) return { score, partyPower, label: "Опасная", tone: "warn" };
  return { score, partyPower, label: "Смертельная!", tone: "danger" };
}

export function readEncounterPresets() {
  const raw = setting(ENCOUNTER_PRESETS_SETTING, null);
  return Array.isArray(raw?.list) ? globalThis.foundry.utils.deepClone(raw.list) : [];
}

async function saveEncounterPresets(list) {
  if (!globalThis.game?.user?.isGM) return;
  await setWorldSetting(ENCOUNTER_PRESETS_SETTING, { list });
}

/** Применить масштабирование к данным актёра при спавне. */
function buildScaledActorOverrides(actor, scaleKey) {
  const sc = ENCOUNTER_SCALES_40K[scaleKey] || ENCOUNTER_SCALES_40K.normal;
  if (scaleKey === "normal") return null;
  const s = actor.system || {};
  const upd = {};
  if (s.wounds) {
    const maxW = Math.max(1, Math.round((Number(s.wounds.max) || 12) * sc.hpMult));
    const curW = Math.max(1, Math.round(maxW * (sc.startPct ?? 1)));
    upd["system.wounds.max"] = maxW;
    upd["system.wounds.value"] = curW;
  }
  if (sc.statDelta && s.characteristics) {
    for (const k of ["ws", "bs", "s", "t", "ag", "wp"]) {
      const base = Number(s.characteristics[k]?.base);
      if (Number.isFinite(base) && base > 0) upd[`system.characteristics.${k}.base`] = Math.max(10, base + sc.statDelta);
    }
  }
  if (sc.armorDelta && s.armor) {
    for (const loc of ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
      const v = Number(s.armor[loc]) || 0;
      upd[`system.armor.${loc}`] = Math.max(0, v + sc.armorDelta);
    }
  }
  return upd;
}

/** Развернуть волну (список строк { uuid, qty, scale }) сеткой токенов на текущей сцене. */
export async function deployEncounterRoster(roster, { startCombat = true, waveName = "Волна" } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Выставлять волны может только ГМ.");
  const scene = globalThis.canvas?.scene;
  if (!scene) return refuse("Откройте сцену для выставления токенов.");
  if (!roster?.length) return refuse("Волна пуста.");

  const grid = scene.grid?.size || 100;
  const piv = globalThis.canvas?.stage?.pivot || { x: (scene.width || 2000) / 2, y: (scene.height || 2000) / 2 };
  const baseX = Math.max(0, Math.round(piv.x / grid) * grid);
  const baseY = Math.max(0, Math.round(piv.y / grid) * grid);

  let folder = globalThis.game.folders.find(f => f.type === "Actor" && f.name === "Волны ГМа");
  const tokenDocs = [];
  let slot = 0;

  for (const row of roster) {
    let actor = await globalThis.fromUuid?.(row.uuid);
    if (!actor) continue;
    // Импортируем актёра из компендиума в мир, если он из пака
    if (actor.pack) {
      if (!folder) folder = await globalThis.Folder.create({ name: "Волны ГМа", type: "Actor" });
      const sourceUuid = actor.uuid;
      const existing = globalThis.game.actors.find(a => a.folder?.id === folder.id
        && (a.getFlag?.(SYS, "encounterSource") || a._stats?.compendiumSource) === sourceUuid);
      if (existing) {
        actor = existing;
      } else {
        const obj = actor.toObject();
        delete obj._id;
        obj.folder = folder.id;
        obj.flags ||= {};
        obj.flags[SYS] = { ...obj.flags[SYS], encounterSource: sourceUuid };
        actor = await globalThis.Actor.create(obj);
      }
    }
    const qty = Math.max(1, Math.min(20, Number(row.qty) || 1));
    const scaleDelta = buildScaledActorOverrides(actor, row.scale);
    for (let i = 0; i < qty; i++) {
      const x = baseX + (slot % 5) * grid;
      const y = baseY + Math.floor(slot / 5) * grid;
      slot++;
      const td = (await actor.getTokenDocument({ x, y, actorLink: false })).toObject();
      td.name = qty > 1 ? `${actor.name} (${i + 1})` : actor.name;
      if (scaleDelta) {
        td.delta = td.delta || {};
        for (const [path, val] of Object.entries(scaleDelta)) {
          globalThis.foundry.utils.setProperty(td.delta, path, val);
        }
      }
      tokenDocs.push(td);
    }
  }

  if (!tokenDocs.length) return refuse("Не удалось создать ни одного токена.");
  const created = await scene.createEmbeddedDocuments("Token", tokenDocs);

  if (startCombat && created.length) {
    const combat = globalThis.game.combat ?? await globalThis.Combat.create({ scene: scene.id });
    const cData = created.map(td => ({ tokenId: td.id, sceneId: scene.id, actorId: td.actorId }));
    const added = await combat.createEmbeddedDocuments("Combatant", cData);
    await combat.rollNPC?.();
    if (!combat.started) await combat.startCombat?.();
    globalThis.ui?.notifications?.info?.(`Волна «${waveName}»: выставлено ${created.length} токенов и добавлено в бой (${added.length})!`);
  } else {
    globalThis.ui?.notifications?.info?.(`Волна «${waveName}»: выставлено ${created.length} токенов на сцену.`);
  }
  return created;
}

/** Запустить сохранённую волну по ID или названию (для [[/wave]], Тревоги и Хаба кампании). */
export async function triggerEncounterWave(idOrName, { startCombat = true } = {}) {
  const list = readEncounterPresets();
  const q = normName(idOrName);
  const hit = list.find(p => p.id === idOrName || normName(p.name) === q || normName(p.name).includes(q));
  if (!hit) return refuse(`Волна не найдена: ${idOrName}`);
  return deployEncounterRoster(hit.roster, { startCombat, waveName: hit.name });
}

export function openEncounterDirector() {
  if (!globalThis.game?.user?.isGM) return refuse("Конструктор столкновений доступен только ГМу.");
  const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-encounter") ?? new EncounterDirectorApp();
  app.render({ force: true });
  return app;
}

export class EncounterDirectorApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-encounter",
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-encounter"],
    window: { title: "Конструктор Столкновений и Волн 40k", icon: "fa-solid fa-skull-crossbones", resizable: true },
    position: { width: 720, height: 640 },
    actions: {
      addCatalog: EncounterDirectorApp.#onAddCatalog,
      qtyDelta: EncounterDirectorApp.#onQtyDelta,
      removeRoster: EncounterDirectorApp.#onRemoveRoster,
      savePreset: EncounterDirectorApp.#onSavePreset,
      deployWave: EncounterDirectorApp.#onDeployWave,
      runPreset: EncounterDirectorApp.#onRunPreset,
      loadPreset: EncounterDirectorApp.#onLoadPreset,
      deletePreset: EncounterDirectorApp.#onDeletePreset,
      openBestiary: EncounterDirectorApp.#onOpenBestiary
    }
  };

  static PARTS = { main: { template: `${GMC_TPL}/encounter-director.hbs` } };

  waveName = "Новая волна";
  query = "";
  roster = [];
  #catalogCache = null;
  #findTimer = null;

  async #loadCatalog() {
    if (this.#catalogCache) return this.#catalogCache;
    const out = [];
    for (const a of globalThis.game?.actors ?? []) {
      if (a.hasPlayerOwner || a.type === "starSystem") continue;
      const w = Number(a.system?.wounds?.max ?? a.system?.magnitude?.start ?? a.system?.structure?.max) || 14;
      out.push({ uuid: a.uuid, name: a.name, img: safeImg(a.img), source: "Мир", power: Math.max(8, w) });
    }
    for (const [packId, label] of [["warhammer-dbc.bestiary", "Бестиарий"], ["warhammer-dbc.vehicles", "Техника"]]) {
      const pack = globalThis.game?.packs?.get?.(packId);
      if (!pack) continue;
      const idx = await pack.getIndex({ fields: ["img", "type"] });
      for (const e of idx) {
        out.push({ uuid: e.uuid, name: e.name, img: safeImg(e.img), source: label, power: packId.includes("vehicles") ? 28 : 16 });
      }
    }
    this.#catalogCache = out.sort((a, b) => compareRu(a.name, b.name));
    return this.#catalogCache;
  }

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/encounter-director.hbs`]);
    const allCat = await this.#loadCatalog();
    const q = normName(this.query);
    const catalog = allCat.filter(c => !q || normName(c.name).includes(q) || normName(c.source).includes(q)).slice(0, 60);
    const scales = Object.entries(ENCOUNTER_SCALES_40K).map(([key, v]) => ({ key, label: v.label }));
    const roster = this.roster.map((r, idx) => ({
      ...r, idx,
      scales: scales.map(s => ({ ...s, selected: s.key === r.scale }))
    }));
    const presets = readEncounterPresets().map(p => ({
      ...p,
      totalUnits: (p.roster || []).reduce((s, r) => s + (Number(r.qty) || 1), 0)
    }));
    return {
      waveName: this.waveName,
      query: this.query,
      roster,
      rosterCount: this.roster.reduce((s, r) => s + (Number(r.qty) || 1), 0),
      threat: evaluateEncounterThreat(this.roster, getPartyActors()),
      presets,
      catalog
    };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    const el = this.element;
    if (!el) return;
    decorateApp(el);
    el.querySelector("input[name='waveName']")?.addEventListener("input", (ev) => { this.waveName = ev.currentTarget.value; });
    el.querySelector("input[name='encFind']")?.addEventListener("input", (ev) => {
      this.query = ev.currentTarget.value;
      clearTimeout(this.#findTimer);
      this.#findTimer = setTimeout(() => {
        if (!this.rendered) return;
        Promise.resolve(this.render()).then(() => {
          const inp = this.element?.querySelector?.("input[name='encFind']");
          if (inp) { inp.focus({ preventScroll: true }); inp.setSelectionRange?.(inp.value.length, inp.value.length); }
        });
      }, 180);
    });
    for (const sel of el.querySelectorAll("select[data-roster-scale]")) {
      sel.addEventListener("change", (ev) => {
        const idx = Number(ev.currentTarget.dataset.rosterScale);
        if (this.roster[idx]) { this.roster[idx].scale = ev.currentTarget.value; this.render(); }
      });
    }
  }

  _onClose(options) {
    clearTimeout(this.#findTimer);
    this.#findTimer = null;
    return super._onClose?.(options);
  }

  async close(options) {
    clearTimeout(this.#findTimer);
    this.#findTimer = null;
    return super.close?.(options);
  }

  static async #onAddCatalog(_ev, target) {
    const cat = await this.#loadCatalog();
    const hit = cat.find(c => c.uuid === target.dataset.uuid);
    if (!hit) return;
    const ex = this.roster.find(r => r.uuid === hit.uuid && r.scale === "normal");
    if (ex) ex.qty++;
    else this.roster.push({ uuid: hit.uuid, name: hit.name, img: hit.img, power: hit.power, qty: 1, scale: "normal" });
    this.render();
  }

  static #onQtyDelta(_ev, target) {
    const idx = Number(target.dataset.idx);
    if (!this.roster[idx]) return;
    this.roster[idx].qty = Math.max(1, Math.min(20, this.roster[idx].qty + (Number(target.dataset.delta) || 0)));
    this.render();
  }

  static #onRemoveRoster(_ev, target) {
    this.roster.splice(Number(target.dataset.idx), 1);
    this.render();
  }

  static async #onSavePreset() {
    if (!this.roster.length) return refuse("Добавьте противников перед сохранением.");
    const list = readEncounterPresets();
    const name = this.waveName.trim() || "Волна";
    const idx = list.findIndex(p => normName(p.name) === normName(name));
    const entry = { id: idx >= 0 ? list[idx].id : randomId(8), name, roster: globalThis.foundry.utils.deepClone(this.roster) };
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    await saveEncounterPresets(list);
    globalThis.ui?.notifications?.info?.(`Волна «${name}» сохранена (доступна через [[/wave ${name}]]).`);
    this.render();
  }

  static async #onDeployWave(_ev, target) {
    await deployEncounterRoster(this.roster, { startCombat: target.dataset.combat === "1", waveName: this.waveName || "Волна" });
  }

  static async #onRunPreset(_ev, target) { await triggerEncounterWave(target.dataset.id, { startCombat: true }); }

  static #onLoadPreset(_ev, target) {
    const hit = readEncounterPresets().find(p => p.id === target.dataset.id);
    if (!hit) return;
    this.waveName = hit.name;
    this.roster = globalThis.foundry.utils.deepClone(hit.roster || []);
    this.render();
  }

  static async #onDeletePreset(_ev, target) {
    await saveEncounterPresets(readEncounterPresets().filter(p => p.id !== target.dataset.id));
    this.render();
  }

  static #onOpenBestiary() { globalThis.game?.warhammerDBC?.openBestiary?.({ tab: "generator" }); }
}
