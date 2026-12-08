// ════════════════════════════════════════════════════════════════════════
//  Хирургикон — окно имплантации (Warhammer DBC).
//  Ripperdoc-стиль: фигура по центру, слоты по системам тела по бокам.
//  Установка = создание предмета-импланта на акторе из компендиума,
//  снятие = удаление. Сторона Л/П — флаг предмета warhammer-dbc.bodySide.
//  Механику имплантов НЕ дублирует — использует те же классификатор/цвета,
//  что и вкладка ТЕЛО.
// ════════════════════════════════════════════════════════════════════════

import { packDocs } from "../helpers/pack-cache.mjs";
import { classifyImplant, implantCatColor } from "../constants/body-map.mjs";
import { buildBioscan } from "../sheets/bioscan.mjs";
import { SURGEON_SLOT_TEMPLATE, ensureTemplates } from "../helpers/template-loader.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const NS = "warhammer-dbc";

const QUAL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };
const IMPL_CAT = {
  mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус",
  mechOther: "Механикус", mechadendrite: "Механикус", bionic: "Бионика",
  cybernetic: "Кибернетика", psybernetic: "Псибернетика", archeotech: "Археотех",
  skitarii: "Скитарии", bioimplant: "Биоимплант", necrodermal: "Гробничная",
};

// SVG-иконки систем (без эмодзи).
const IC = (body) => `<svg class="wh-surg-ic" viewBox="0 0 16 16" width="14" height="14" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS = {
  brain:  IC(`<path d="M8 2.6C6 2.6 5 4 5 5.4 3.8 5.7 3.2 6.7 3.7 7.8 3 8.6 3.3 10 4.4 10.4 4.6 11.6 5.7 12.4 8 12.4V2.6Z"/><path d="M8 2.6C10 2.6 11 4 11 5.4 12.2 5.7 12.8 6.7 12.3 7.8 13 8.6 12.7 10 11.6 10.4 11.4 11.6 10.3 12.4 8 12.4"/>`),
  eye:    IC(`<path d="M2 8S4.4 4.2 8 4.2 14 8 14 8 11.6 11.8 8 11.8 2 8 2 8Z"/><circle cx="8" cy="8" r="2.1" fill="currentColor" stroke="none"/>`),
  skin:   IC(`<path d="M2.5 5.5C5 4 11 4 13.5 5.5M2.5 8C5 6.5 11 6.5 13.5 8M2.5 10.5C5 9 11 9 13.5 10.5"/>`),
  lungs:  IC(`<path d="M8 3v5"/><path d="M8 8H6C4.3 8 3.4 9.2 3.4 11l.2 2h2.6C7 15 8 14 8 12.4Z" fill="currentColor" fill-opacity="0.25"/><path d="M8 8h2c1.7 0 2.6 1.2 2.6 3l-.2 2h-2.6C9 15 8 14 8 12.4"/>`),
  heart:  IC(`<path d="M8 13.2S2.8 9.6 2.8 6.1A2.6 2.6 0 0 1 8 4.8 2.6 2.6 0 0 1 13.2 6.1C13.2 9.6 8 13.2 8 13.2Z" fill="currentColor" fill-opacity="0.3"/>`),
  bone:   IC(`<path d="M4.6 11.4 11.4 4.6"/><circle cx="3.4" cy="12.6" r="1.5"/><circle cx="4.9" cy="11.1" r="1.5"/><circle cx="12.6" cy="3.4" r="1.5"/><circle cx="11.1" cy="4.9" r="1.5"/>`),
  arm:    IC(`<path d="M4 3v4.5A3.5 3.5 0 0 0 7.5 11H13" stroke-width="1.6"/><circle cx="4" cy="3" r="1.3" fill="currentColor" stroke="none"/><circle cx="13" cy="11" r="1.6"/>`),
  leg:    IC(`<path d="M6 2.5V8l3.5 5.5" stroke-width="1.6"/><circle cx="6" cy="2.5" r="1.3" fill="currentColor" stroke="none"/><path d="M9.5 13.5H13"/>`),
  tent:   IC(`<path d="M2.5 13.5C5 13.5 5 9 8 9s3-4.5 5.5-6"/><circle cx="13.5" cy="3" r="1.6" fill="currentColor" stroke="none"/><circle cx="8" cy="9" r="1" fill="currentColor" stroke="none"/>`),
  chip:   IC(`<rect x="4" y="4" width="8" height="8" rx="1"/><path d="M4 7H2M4 9H2M12 7h2M12 9h2M7 4V2M9 4V2M7 12v2M9 12v2"/><rect x="6.5" y="6.5" width="3" height="3" fill="currentColor" stroke="none"/>`),
};

// Слоты по системам тела (kind из classifyImplant → система). null = «прочее».
const SYSTEMS = [
  { id: "cortex",  label: "Лобная кора",       icon: ICONS.brain, kinds: ["cranial"] , loci: "cranial", parts: "head" },
  { id: "ocular",  label: "Окулярная система", icon: ICONS.eye,   kinds: ["eye"], sideable: true , loci: "eye:left eye:right", parts: "head" },
  { id: "respir",  label: "Дыхательная",       icon: ICONS.lungs, kinds: ["respirator", "lung"] , loci: "respirator lung", parts: "body" },
  { id: "circ",    label: "Кровеносная",       icon: ICONS.heart, kinds: ["heart"] , loci: "heart", parts: "body" },
  { id: "skel",    label: "Скелет",            icon: ICONS.bone,  kinds: ["skeleton"] , loci: "skeleton", parts: "body" },
  { id: "skin",    label: "Кожа",              icon: ICONS.skin,  kinds: ["skin"] , loci: "skin", parts: "head body leftArm rightArm leftLeg rightLeg" },
  { id: "arms",    label: "Руки",              icon: ICONS.arm,   kinds: ["arm"], sideable: true , loci: "arm:left arm:right", parts: "leftArm rightArm" },
  { id: "legs",    label: "Ноги",              icon: ICONS.leg,   kinds: ["leg"], sideable: true , loci: "leg:left leg:right", parts: "leftLeg rightLeg" },
  { id: "mech",    label: "Механодендриты",    icon: ICONS.tent,  kinds: ["mechadendrite"] , loci: "mechadendrite", parts: "body" },
  { id: "other",   label: "Прочее",            icon: ICONS.chip,  kinds: [null, "torso", "fullbody"] , loci: "torso other fullbody", parts: "body" },
];

const NS_INST = "installed"; // флаг «хирургически установлен»
const isImplantItem = (i) => i?.type === "implant" || i?.type === "cybernetic";
// «English / Русский» → русская часть (полное имя — в подсказке).
const ruName = (n = "") => (n.includes(" / ") ? n.split(" / ").slice(1).join(" / ") : n);
const kindOf = (item) => classifyImplant(item.name, item.system?.installed)?.kind || null;
const _surgeonWinId = (actor) => "wh-surgeon-" + String(actor?.uuid || actor?.id || "").replace(/[^A-Za-z0-9_-]/g, "-");
const _canEditActor = (actor) => !!(actor && (game.user?.isGM || actor.isOwner));

function _normImplantName(name = "") {
  return String(name || "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function _implantKeys(name = "") {
  const raw = String(name || "");
  const full = _normImplantName(raw);
  if (!full) return { full: "", halves: [], bilingual: false };
  const slash = raw.indexOf("/");
  if (slash < 0) return { full, halves: [full], bilingual: false };
  const left = _normImplantName(raw.slice(0, slash));
  const right = _normImplantName(raw.slice(slash + 1));
  const halves = [...new Set([left, right].filter(Boolean))];
  return { full, halves, bilingual: halves.length > 1 };
}

function _implantMatches(aKeys, bKeys, halfCounts = null) {
  if (!aKeys?.full || !bKeys?.full) return false;
  if (aKeys.full === bKeys.full) return true;
  if (aKeys.bilingual !== bKeys.bilingual) {
    const single = aKeys.bilingual ? bKeys.full : aKeys.full;
    const bi = aKeys.bilingual ? aKeys : bKeys;
    if (!bi.halves.includes(single)) return false;
    if (halfCounts && (halfCounts.get(single) || 0) > 1) return false;
    return true;
  }
  return false;
}

function _resolveActor(actorUuid, actorId) {
  if (actorUuid && typeof fromUuidSync === "function") {
    try {
      const doc = fromUuidSync(actorUuid);
      if (doc) return doc.actor ?? doc;
      if (actorUuid.includes(".Token.")) return null;
    } catch (e) { /* игнорируем некорректный uuid */ }
  }
  return game.actors?.get(actorId) ?? null;
}

export class SurgeonWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-surgeon"],
    position: { width: Math.min(1080, (globalThis.innerWidth || 1200) - 60), height: Math.min(760, (globalThis.innerHeight || 900) - 60) },
    window: { resizable: true, icon: "fa-solid fa-screwdriver-wrench" }
  };
  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/surgeon.hbs", scrollable: [".wh-surg-col"] }
  };

  constructor(actor, options = {}) {
    const pos = {
      width: Math.min(1080, (globalThis.innerWidth || 1200) - 60),
      height: Math.min(760, (globalThis.innerHeight || 900) - 60)
    };
    super(foundry.utils.mergeObject({ id: _surgeonWinId(actor), position: pos }, options, { inplace: false }));
    this.actorId = actor.id;
    this.actorUuid = actor.uuid || (actor.id ? `Actor.${actor.id}` : "");
    this._busy = false;
    this._lastHalfCounts = null;
    this._scheduleRender = foundry.utils.debounce(() => { if (this.rendered) this.render(); }, 120);
    this._hookIds = [];
  }
  get actor() { return _resolveActor(this.actorUuid, this.actorId); }
  get title() { return `Хирургеон — ${this.actor?.name || ""}`; }

  async _prepareContext(options) {
    await ensureTemplates([SURGEON_SLOT_TEMPLATE]);
    return { ...(await super._prepareContext(options)), ...(await this.getData()) };
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    // Импланты меняются и с листа (снятие, правка) — окно перерисовывается само.
    const mine = (item) => {
      if (!isImplantItem(item)) return false;
      const p = item.parent;
      if (!p) return false;
      return this.actorUuid ? (p.uuid === this.actorUuid) : (p.id === this.actorId);
    };
    for (const h of ["createItem", "updateItem", "deleteItem"])
      this._hookIds.push([h, Hooks.on(h, (item) => { if (mine(item)) this._scheduleRender(); })]);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    decorateCogFrame(this.element);
    const part = this.element.querySelector('[data-application-part="main"]') ?? this.element;
    this.activateListeners(part);
  }

  _onClose(options) {
    for (const [h, id] of this._hookIds) Hooks.off(h, id);
    this._hookIds = [];
    super._onClose(options);
  }

  async _library() {
    let docs = [];
    try {
      const p = game.packs.get(NS + ".implants");
      if (p) docs = await packDocs(p.collection);
    } catch (e) {
      console.warn("warhammer-dbc | surgeon implants:", e);
      return [];
    }
    return docs.map(d => ({
      uuid: d.uuid, name: d.name,
      category: d.system?.category || "cybernetic",
      kind: classifyImplant(d.name, d.system?.installed)?.kind || null,
      keys: _implantKeys(d.name),
    }));
  }

  async getData() {
    const actor = this.actor;
    if (!actor) return { missing: true };

    const items = actor.items.filter(isImplantItem);
    const isInstalled = i => !!i.getFlag(NS, NS_INST);

    // Фигура строится ТОЛЬКО из установленных (флаг).
    const raw = items.filter(isInstalled).map(i => {
      const side = i.getFlag?.(NS, "bodySide");
      return { id: i.id, name: i.name, installed: i.system.installed || "", category: i.system.category || "cybernetic",
               side: (side === "left" || side === "right") ? side : undefined };
    });
    const bioscan = buildBioscan({ uid: "surg-" + String(actor.uuid || actor.id).replace(/[^A-Za-z0-9_-]/g, "-"), implants: raw, absorption: actor.system.absorption || {},
      bodyType: actor.system.bodyType || "male", plates: false,
      mechMark: raw.some(i => /cyber-?mantle|кибер-?мантия/i.test(i.name)) });

    const lib = await this._library();
    const halfCounts = new Map();
    for (const d of lib) {
      if (!d.keys?.bilingual) continue;
      for (const h of d.keys.halves) halfCounts.set(h, (halfCounts.get(h) || 0) + 1);
    }
    this._lastHalfCounts = halfCounts;
    const itemKeys = new Map(items.map(i => [i.id, _implantKeys(i.name)]));

    const systems = SYSTEMS.map(sys => {
      const kset = new Set(sys.kinds);
      const inSys = i => kset.has(kindOf(i));
      const sysItems = items.filter(inSys);
      const installed = sysItems.filter(isInstalled).map(i => ({
        id: i.id, name: ruName(i.name), full: i.name,
        catColor: implantCatColor(i.system.category),
        quality: QUAL[i.system.quality] ?? "",
        side: i.getFlag?.(NS, "bodySide") || "",
      }));
      // «Со склада» — предметы на акторе, но не установленные.
      const owned = sysItems.filter(i => !isInstalled(i))
        .map(i => ({ id: i.id, name: i.name }))
        .sort((a, b) => a.name.localeCompare(b.name, "ru"));
      // Компендиум — сгруппировано по категории (детальная сортировка).
      // ПАРНЫЕ системы (глаза/руки/ноги) допускают ДВА экземпляра — по одному
      // на сторону, НО если на складе уже лежит неустановленный экземпляр,
      // скрываем его из компендиума, чтобы игрок ставил свой, а не плодил дубли.
      const limit = sys.sideable ? 2 : 1;
      const cntByKey = new Map();
      const uninstalledByKey = new Map();
      const byCat = {};
      for (const d of lib) {
        if (!kset.has(d.kind)) continue;
        const dKey = d.keys.full;
        if (!sys.sideable) {
          if (items.some(i => _implantMatches(itemKeys.get(i.id), d.keys, halfCounts))) continue;
        } else {
          let total = cntByKey.get(dKey);
          let unst = uninstalledByKey.get(dKey);
          if (total === undefined) {
            total = 0; unst = 0;
            for (const i of sysItems) {
              if (!_implantMatches(itemKeys.get(i.id), d.keys, halfCounts)) continue;
              total++;
              if (!isInstalled(i)) unst++;
            }
            cntByKey.set(dKey, total);
            uninstalledByKey.set(dKey, unst);
          }
          if (unst > 0 || total >= limit) continue;
        }
        const lbl = IMPL_CAT[d.category] ?? d.category ?? "—";
        (byCat[lbl] = byCat[lbl] || []).push({ uuid: d.uuid, name: d.name });
      }
      const groups = Object.entries(byCat)
        .map(([label, arr]) => ({ label, items: arr.sort((a, b) => a.name.localeCompare(b.name, "ru")) }))
        .sort((a, b) => a.label.localeCompare(b.label, "ru"));
      return { id: sys.id, label: sys.label, icon: sys.icon, sideable: !!sys.sideable, loci: sys.loci, parts: sys.parts,
               installed, count: installed.length,
               available: { owned, groups, has: owned.length > 0 || groups.length > 0 } };
    });

    const mid = Math.ceil(systems.length / 2);
    return {
      actorName: actor.name,
      bioscan,
      systemsL: systems.slice(0, mid), systemsR: systems.slice(mid),
      implantTotal: items.filter(isInstalled).length,
    };
  }

  activateListeners(html) {
    const el = html[0] ?? html;

    // Наведение на слот системы — подсветка её меток и частей тела на скане.
    el.querySelectorAll(".wh-surg-slot[data-loci]").forEach(slot => {
      const loci = (slot.dataset.loci || "").split(" ").filter(Boolean);
      const parts = (slot.dataset.parts || "").split(" ").filter(Boolean);
      const set = (on) => {
        loci.forEach(k => el.querySelectorAll(`.bs-mark[data-locus="${k}"]`).forEach(m => m.classList.toggle("is-hot", on)));
        parts.forEach(k => el.querySelectorAll(`.bs-part[data-loc="${k}"]`).forEach(m => m.classList.toggle("is-hot", on)));
      };
      slot.addEventListener("mouseenter", () => set(true));
      slot.addEventListener("mouseleave", () => set(false));
    });
    // Клик по метке на скане — прокрутить к слоту её системы.
    el.querySelectorAll(".bs-mark[data-locus]").forEach(m => m.addEventListener("click", () => {
      const slot = [...el.querySelectorAll(".wh-surg-slot[data-loci]")].find(s => s.dataset.loci.split(" ").includes(m.dataset.locus));
      if (!slot) return;
      slot.scrollIntoView({ block: "nearest", behavior: "smooth" });
      slot.classList.add("is-flash"); setTimeout(() => slot.classList.remove("is-flash"), 900);
    }));

    // Имплантировать: «own:<id>» — установить имеющийся (флаг); «lib:<uuid>» — создать из компендиума и установить.
    el.querySelectorAll("[data-install]").forEach(sel => sel.addEventListener("change", async e => {
      if (this._busy) { e.target.value = ""; return; }
      const actor = this.actor;
      if (!_canEditActor(actor)) { e.target.value = ""; return; }
      const v = e.target.value; if (!v) return;
      const [src, ref] = v.split(/:(.+)/);
      // Для парной системы (глаза/руки/ноги) сразу занимаем свободную сторону,
      // чтобы два одинаковых импланта не висели без Л/П и не путались.
      const sysId = e.target.dataset.install;   // data-install="{{id}}" — id системы
      const sysDef = SYSTEMS.find(s => s.id === sysId);
      const freeSide = (a) => {
        if (!sysDef?.sideable || !a) return null;
        const kset = new Set(sysDef.kinds);
        const used = new Set(a.items
          .filter(i => isImplantItem(i) && kset.has(kindOf(i)) && i.getFlag(NS, NS_INST))
          .map(i => i.getFlag(NS, "bodySide")).filter(Boolean));
        return used.has("left") ? (used.has("right") ? null : "right") : "left";
      };
      this._busy = true;
      e.target.value = "";
      e.target.disabled = true;
      try {
        if (src === "own") {
          const item = actor.items.get(ref);
          if (item && isImplantItem(item)) {
            const side = item.getFlag(NS, "bodySide") ? null : freeSide(actor);
            const patch = { [`flags.${NS}.${NS_INST}`]: true };
            if (side) patch[`flags.${NS}.bodySide`] = side;
            await item.update(patch);
            ui.notifications?.info(`🔧 Имплантировано: ${item.name}`);
          }
        } else if (src === "lib") {
          const doc = await fromUuid(ref);
          const liveActor = this.actor;
          if (!doc || !isImplantItem(doc) || !_canEditActor(liveActor)) return;
          // Повторная проверка прямо перед созданием — защита от асинхронной гонки дублирования.
          const docKeys = _implantKeys(doc.name);
          const liveImplants = liveActor.items.filter(isImplantItem);
          if (sysDef?.sideable) {
            const kset = new Set(sysDef.kinds);
            const same = liveImplants.filter(i => kset.has(kindOf(i)) && _implantMatches(_implantKeys(i.name), docKeys, this._lastHalfCounts));
            if (same.some(i => !i.getFlag(NS, NS_INST)) || same.length >= 2) return;
          } else {
            if (liveImplants.some(i => _implantMatches(_implantKeys(i.name), docKeys, this._lastHalfCounts))) return;
          }
          const obj = doc.toObject(); delete obj._id;
          foundry.utils.setProperty(obj, `flags.${NS}.${NS_INST}`, true);
          const side = freeSide(liveActor);
          if (side) foundry.utils.setProperty(obj, `flags.${NS}.bodySide`, side);
          await liveActor.createEmbeddedDocuments("Item", [obj]);
          ui.notifications?.info(`🔧 Имплантировано: ${doc.name}${side ? (side === "left" ? " (левый)" : " (правый)") : ""}`);
        }
        this._scheduleRender();
      } finally {
        this._busy = false;
        if (e.target.isConnected) e.target.disabled = false;
      }
    }));

    // Извлечь имплант (снять установку — предмет остаётся в снаряжении).
    el.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", async () => {
      const actor = this.actor;
      if (!_canEditActor(actor)) return;
      const item = actor.items.get(b.dataset.remove); if (!item) return;
      await item.unsetFlag(NS, NS_INST);
      if (item.system?.shield?.status === "active" || item.system?.shield?.equipped) {
        const shPatch = { "system.shield.status": "inactive", "system.shield.equipped": false };
        if (!item.system.shield.isSpecialRating) shPatch["system.shield.currentRating"] = 0;
        await item.update(shPatch);
      }
      ui.notifications?.info(`Имплант извлечён (в снаряжении): ${item.name}`);
      this._scheduleRender();
    }));

    // Сторона Л/П.
    el.querySelectorAll("[data-side-btn]").forEach(b => b.addEventListener("click", async () => {
      const actor = this.actor;
      if (!_canEditActor(actor)) return;
      const item = actor.items.get(b.dataset.item); if (!item) return;
      const side = b.dataset.sideBtn;
      if (side !== "left" && side !== "right") return;
      const cur = item.getFlag(NS, "bodySide");
      if (cur === side) await item.unsetFlag(NS, "bodySide"); else await item.setFlag(NS, "bodySide", side);
      this._scheduleRender();
    }));

    // Открыть лист импланта.
    el.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => {
      this.actor?.items?.get(b.dataset.open)?.sheet?.render(true);
    }));
  }
}

export function openSurgeon(actor) {
  if (!actor) return null;
  const existing = foundry.applications.instances.get(_surgeonWinId(actor));
  if (existing) { existing.render({ force: true }); existing.bringToFront?.(); return existing; }
  const app = new SurgeonWindow(actor);
  app.render({ force: true });
  return app;
}
