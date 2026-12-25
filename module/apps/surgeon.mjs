// ════════════════════════════════════════════════════════════════════════
//  Хирургеон — окно имплантации (Warhammer DBC · Reliquary Medicae Bay).
//  • Фигура 3D-рентгена по центру, 10 систем тела по бокам, встроенный
//    живописный Каталог всех имплантов (275+ позиций из компендиума,
//    канонических библиотек, мировых предметов ГМа и склада актора).
//  • Без нативных <select>: тактильные кованые фильтры систем/категорий,
//    живой поиск, выбор качества при установке и кузня своих имплантов.
//  • Кнопка «Синхронизация» обновляет компендиум implants и импланты актора.
//  • Установка = создание предмета-импланта (или включение со склада),
//    снятие = извлечение на склад (с отключением встроенного щита).
// ════════════════════════════════════════════════════════════════════════

import { packDocs, invalidatePack } from "../helpers/pack-cache.mjs";
import { implantCatColor } from "../constants/body-map.mjs";
import { effectiveImplantQuality, isMechanicusFrame, resolveActorFrameState } from "../constants/implant-mechanics.mjs";
import { buildBioscan } from "../sheets/bioscan.mjs";
import { MECHADENDRITE_PRESET_ORDER, MECHADENDRITE_PRESET_META, resolveSingleMechadendritePreset } from "../sheets/bioscan-mechadendrites.mjs";
import { buildScourgeNaturalWeaponData } from "../constants/scourge-natural-weapons.mjs";
import { SURGEON_SLOT_TEMPLATE, ensureTemplates } from "../helpers/template-loader.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { resolveSheetItemIcon } from "../helpers/hud-icons.mjs";
import { resolveHitScan } from "../ui/cogitator-terminal.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import {
  SURGEON_NS,
  SURGEON_INST_FLAG,
  QUAL_LABELS,
  QUALITY_CHOICES,
  IMPL_CAT_LABELS,
  IMPL_CATEGORY_CHOICES,
  SURGEON_SYSTEMS,
  isImplantItem,
  isImplantInstalled,
  getImplantFlag,
  splitImplantTitle,
  kindOfImplant,
  systemDefById,
  pickFreeBodySide,
  activateImplant,
  mergeImplantCatalog,
  checkImplantEligibility,
  buildSurgeonCatalogView,
  planFrameInstallTransition,
  prepareImplantCreationData
} from "./surgeon-catalog.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const NS = SURGEON_NS;
const NS_INST = SURGEON_INST_FLAG;

// Сохраняем карту качеств для совместимости и быстрого переключения (Poor..Artisan).
const QUAL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };
const QUAL_CYCLE = ["poor", "common", "good", "best", "artisan"];
// Поддержка fullbody-имплантов — через систему «Торс и прочее» (SURGEON_SYSTEMS).
const SYSTEMS = SURGEON_SYSTEMS;

const _surgeonWinId = (actor) => "wh-surgeon-" + String(actor?.uuid || actor?.id || "").replace(/[^A-Za-z0-9_-]/g, "-");
const _canEditActor = (actor) => !!(actor && (game.user?.isGM || actor.isOwner));

/** Создаёт естественное оружие Бичевателя для установленного биоимпланта (дедуплицировано по grantedByImplantId). */
export async function ensureScourgeNaturalWeapon(actor, implantItem) {
  if (!actor || !implantItem) return null;
  const scourgeWpn = buildScourgeNaturalWeaponData(implantItem);
  if (!scourgeWpn) return null;
  const implId = implantItem.id || implantItem._id;
  const items = Array.isArray(actor.items) ? actor.items : (actor.items?.contents ?? [...(actor.items || [])]);
  const exists = items.some(i => i?.type === "weapon" && (
    i.flags?.[NS]?.grantedByImplantId === implId || i.getFlag?.(NS, "grantedByImplantId") === implId
  ));
  if (exists) return null;
  const res = await actor.createEmbeddedDocuments("Item", [scourgeWpn]);
  return Array.isArray(res) ? res[0] : res;
}

export class SurgeonWindow extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-surgeon"],
    position: {
      width: Math.min(1180, (globalThis.innerWidth || 1280) - 48),
      height: Math.min(820, (globalThis.innerHeight || 920) - 48)
    },
    window: { resizable: true, icon: "fa-solid fa-screwdriver-wrench" }
  };

  static PARTS = {
    main: {
      template: "systems/warhammer-dbc/templates/apps/surgeon.hbs",
      scrollable: [".wh-surg-col-l", ".wh-surg-col-r", ".wh-surg-cat-grid", ".wh-surg-custom-scroll"]
    }
  };

  constructor(actor, options = {}) {
    const pos = {
      width: Math.min(1180, (globalThis.innerWidth || 1280) - 48),
      height: Math.min(820, (globalThis.innerHeight || 920) - 48)
    };
    super(foundry.utils.mergeObject({ id: _surgeonWinId(actor), position: pos }, options, { inplace: false }));
    this.actorId = actor.id;
    this.actorUuid = actor.uuid || (actor.id ? `Actor.${actor.id}` : "");
    this._busy = false;
    this._syncing = false;
    this._view = "body"; // "body" | "catalog" | "custom"
    this._catSystem = "all";
    this._catFilter = "all";
    this._catQuery = "";
    this._catQuality = "auto";
    this._expandedKeys = new Set();
    this._customDraft = {
      name: "",
      systemId: "cortex",
      category: "cybernetic",
      quality: "common",
      effect: ""
    };
    this._catalog = { entries: [], halfCounts: new Map() };
    this._catalogByKey = new Map();
    this._escHandler = null;
    this._scheduleRender = foundry.utils.debounce(() => { if (this.rendered) this.render(); }, 100);
    this._hookIds = [];
  }

  get actor() { return resolveActor({ uuid: this.actorUuid, id: this.actorId }); }
  get title() { return `Хирургеон — ${this.actor?.name || ""}`; }

  async _prepareContext(options) {
    await Promise.all([ensureStyle("surgeon"), ensureTemplates([SURGEON_SLOT_TEMPLATE])]);
    return { ...(await super._prepareContext(options)), ...(await this.getData()) };
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    const isMyActor = (a) => {
      if (!a) return false;
      return this.actorUuid ? (a.uuid === this.actorUuid) : (a.id === this.actorId);
    };
    const mine = (item) => isImplantItem(item) && isMyActor(item.parent);
    for (const h of ["createItem", "updateItem", "deleteItem"]) {
      this._hookIds.push([h, Hooks.on(h, (item) => { if (mine(item)) this._scheduleRender(); })]);
    }
    this._hookIds.push(["updateActor", Hooks.on("updateActor", (a) => { if (isMyActor(a)) this._scheduleRender(); })]);

    this._escHandler = (ev) => {
      if (ev.key === "Escape" && this._view !== "body" && this.element?.contains(document.activeElement || this.element)) {
        ev.preventDefault();
        ev.stopPropagation();
        this._view = "body";
        this.render();
      }
    };
    this.element?.addEventListener("keydown", this._escHandler);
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
    if (this._escHandler) {
      this.element?.removeEventListener("keydown", this._escHandler);
      this._escHandler = null;
    }
    super._onClose(options);
  }

  async _loadCatalog() {
    const worldDocs = (game.items?.contents ?? []).filter(isImplantItem);
    const p = game.packs.get(NS + ".implants");
    const docsPromise = p ? packDocs(p.collection).catch(e => {
      console.warn("warhammer-dbc | surgeon implants pack:", e);
      return [];
    }) : Promise.resolve([]);
    const docs = await docsPromise;
    const sig = `${docs.length}:${worldDocs.length}:${worldDocs.map(d => `${d.id}:${d.name}`).join(",")}`;
    if (this._catalog && this._catalogDocsRef === docs && this._catalogSig === sig) {
      return this._catalog;
    }
    if (!this._implantLibrary) {
      const mod = await import("../constants/implants.mjs");
      this._implantLibrary = mod.IMPLANT_LIBRARY || [];
    }
    const merged = mergeImplantCatalog({
      packDocs: docs,
      libraryDocs: this._implantLibrary,
      worldDocs
    });
    this._catalog = merged;
    this._catalogDocsRef = docs;
    this._catalogSig = sig;
    this._catalogByKey = new Map(merged.entries.map(e => [e.key, e]));
    return merged;
  }

  async getData() {
    const actor = this.actor;
    if (!actor) return { missing: true };

    const canEdit = _canEditActor(actor);
    const items = actor.items.filter(isImplantItem);
    const installedItems = items.filter(isImplantInstalled);
    const stowedItems = items.filter(i => !isImplantInstalled(i));

    // 3D-рентген биоскан строится ТОЛЬКО из установленных имплантов и точного профиля скана актора.
    const raw = installedItems.map(i => {
      const side = getImplantFlag(i, "bodySide");
      const mechPreset = getImplantFlag(i, "mechPreset") || "";
      return {
        id: i.id,
        name: i.name,
        installed: i.system?.installed || "",
        category: i.system?.category || "cybernetic",
        side: (side === "left" || side === "right") ? side : undefined,
        mechPreset
      };
    });
    const hitScan = resolveHitScan(actor);
    const bioscan = buildBioscan({
      uid: "surg-" + String(actor.uuid || actor.id).replace(/[^A-Za-z0-9_-]/g, "-"),
      implants: raw,
      absorption: actor.system?.absorption || {},
      bodyType: actor.system?.bodyType || "male",
      plates: false,
      mechMark: raw.some(i => /cyber-?mantle|кибер-?мантия/i.test(i.name)),
      scanSrc: hitScan?.bareSrc || ""
    });

    const catalog = await this._loadCatalog();

    // Подсчёт доступных и складских позиций по каждой из 10 систем
    const ownedBySys = new Map();
    for (const i of stowedItems) {
      const k = kindOfImplant(i);
      const sys = SYSTEMS.find(s => s.kinds.includes(k)) || SYSTEMS[SYSTEMS.length - 1];
      ownedBySys.set(sys.id, (ownedBySys.get(sys.id) || 0) + 1);
    }
    const availBySys = new Map();
    for (const e of catalog.entries) {
      availBySys.set(e.systemId, (availBySys.get(e.systemId) || 0) + 1);
    }

    const frameState = resolveActorFrameState(installedItems);
    const systems = SYSTEMS.map(sys => {
      const kset = new Set(sys.kinds);
      const installed = installedItems
        .filter(i => kset.has(kindOfImplant(i)))
        .map((i, idx) => {
          const title = splitImplantTitle(i.name);
          const isFrame = isMechanicusFrame(i);
          const qKey = String(i.system?.quality || "common").toLowerCase();
          const effQ = effectiveImplantQuality(i, frameState.qualityBoost);
          const baseQualLabel = QUAL[qKey] ?? QUAL_LABELS[qKey] ?? "";
          const effQualLabel = QUAL[effQ] ?? QUAL_LABELS[effQ] ?? baseQualLabel;
          const boosted = !isFrame && effQ !== qKey;
          const qualityLabel = isFrame ? "" : (boosted ? `${baseQualLabel}→${effQualLabel}` : baseQualLabel);
          const qualityTooltip = boosted
            ? `Базовое качество ${baseQualLabel}, повышено Максимусом до ${effQualLabel} — клик для смены`
            : `Качество ${baseQualLabel} — клик для смены`;
          const mechKey = sys.id === "mech"
            ? resolveSingleMechadendritePreset({ name: i.name, mechPreset: getImplantFlag(i, "mechPreset") || "" }, idx)
            : "";
          const mechMeta = mechKey ? (MECHADENDRITE_PRESET_META[mechKey] || null) : null;
          return {
            id: i.id,
            name: title.ru,
            full: i.name,
            img: resolveSheetItemIcon(i),
            catLabel: isFrame ? "Фрейм" : (IMPL_CAT_LABELS[i.system?.category] ?? i.system?.category ?? ""),
            catColor: implantCatColor(i.system?.category),
            isFrame,
            qualityKey: qKey,
            quality: qualityLabel,
            qualityTooltip,
            side: getImplantFlag(i, "bodySide") || "",
            mechPreset: mechKey,
            mechPresetLabel: mechMeta?.short || "",
            mechPresetTitle: mechMeta?.label || ""
          };
        });
      return {
        id: sys.id,
        label: sys.label,
        shortLabel: sys.shortLabel,
        iconImg: sys.iconImg,
        sideable: !!sys.sideable,
        loci: sys.loci,
        parts: sys.parts,
        installed,
        count: installed.length,
        ownedCount: ownedBySys.get(sys.id) || 0,
        catalogCount: availBySys.get(sys.id) || 0,
        canEdit
      };
    });

    // Каталог для режима «catalog»: рендерим полный отфильтрованный по системе/категории список,
    // а текстовый запрос применяем через _applyLiveSearchFilter в activateListeners, чтобы очистка поиска не теряла карточки.
    const catalogView = buildSurgeonCatalogView({
      actorItems: items,
      catalog,
      systemId: this._catSystem,
      category: this._catFilter,
      query: ""
    });
    const catalogItems = catalogView.items.map(it => ({
      ...it,
      expanded: this._expandedKeys.has(it.key),
      hasLongText: Boolean(it.fullText && it.fullText.length > (it.summary?.length || 0) + 8)
    }));

    const qualityChoices = QUALITY_CHOICES.map(q => ({
      ...q,
      active: this._catQuality === q.id
    }));

    const activeSystemDef = this._catSystem === "all" ? null : systemDefById(this._catSystem);
    const customSystems = SYSTEMS.map(s => ({
      id: s.id,
      label: s.shortLabel,
      fullLabel: s.label,
      active: this._customDraft.systemId === s.id
    }));
    const customCategories = IMPL_CATEGORY_CHOICES.map(c => ({
      ...c,
      color: implantCatColor(c.id),
      active: this._customDraft.category === c.id
    }));
    const customQualities = QUALITY_CHOICES.filter(q => q.id !== "auto").map(q => ({
      ...q,
      active: this._customDraft.quality === q.id
    }));

    const mid = Math.ceil(systems.length / 2);
    return {
      actorName: actor.name,
      canEdit,
      isGM: Boolean(game.user?.isGM),
      isSyncing: this._syncing,
      view: this._view,
      isBodyView: this._view === "body",
      isCatalogView: this._view === "catalog",
      isCustomView: this._view === "custom",
      bioscan,
      scanCode: hitScan?.code || "MEDICAE // SCAN",
      systemsL: systems.slice(0, mid),
      systemsR: systems.slice(mid),
      implantTotal: installedItems.length,
      stowedTotal: stowedItems.length,
      libraryTotal: catalog.entries.length,
      catalogHeading: activeSystemDef ? activeSystemDef.label : "Все анатомические системы",
      catalogQuery: this._catQuery,
      catalogItems,
      catalogCount: catalogItems.length,
      systemPills: catalogView.systemPills,
      categoryPills: catalogView.categoryPills,
      qualityChoices,
      customDraft: this._customDraft,
      customSystems,
      customCategories,
      customQualities
    };
  }


  async _ensureScourgeNaturalWeapon(actor, implantItem) {
    return ensureScourgeNaturalWeapon(actor, implantItem);
  }

  async _installFromKey(key) {
    if (this._busy) return;
    const actor = this.actor;
    if (!_canEditActor(actor)) return;

    const [src, ref] = String(key || "").split(/:(.+)/);
    if (!src || !ref) return;

    this._busy = true;
    try {
      if (src === "own") {
        const item = actor.items.get(ref);
        if (!item || !isImplantItem(item)) return;
        const allActorItems = actor.items.contents ?? [...actor.items];
        const framePlan = planFrameInstallTransition(allActorItems, item, { actorRace: actor.system?.race });
        const replaced = framePlan.toExtract.map(old => splitImplantTitle(old.name).ru);
        for (const w of framePlan.warnings) ui.notifications?.warn(w);

        const sysDef = systemDefById(SYSTEMS.find(s => s.kinds.includes(kindOfImplant(item)))?.id || "other");
        const existingSide = getImplantFlag(item, "bodySide");
        const side = pickFreeBodySide(allActorItems, sysDef, existingSide);
        if (sysDef?.sideable && !side) return ui.notifications?.warn("Для импланта нет свободной стороны.");
        const patch = { [`flags.${NS}.${NS_INST}`]: true };
        if (side) patch[`flags.${NS}.bodySide`] = side;
        if (!framePlan.isFrame && this._catQuality !== "auto" && QUAL[this._catQuality]) {
          patch["system.quality"] = this._catQuality;
        }
        await activateImplant(actor, item, patch, framePlan.toExtract);
        await this._ensureScourgeNaturalWeapon(actor, item);
        const repNote = replaced.length ? ` (заменён: ${replaced.join(", ")})` : "";
        ui.notifications?.info(`Имплантировано со склада: ${splitImplantTitle(item.name).ru}${side ? (side === "left" ? " (Л)" : " (П)") : ""}${repNote}`);
        this._scheduleRender();
        return;
      }

      const entry = this._catalogByKey.get(key);
      if (!entry) return;
      const sysDef = systemDefById(entry.systemId);
      const liveActor = this.actor;
      if (!_canEditActor(liveActor)) return;

      const liveImplants = liveActor.items.filter(isImplantItem);
      const elig = checkImplantEligibility(liveImplants, entry, sysDef, this._catalog.halfCounts);
      if (!elig.canInstall) {
        ui.notifications?.warn(`«${entry.ruName}» уже установлен в максимальном числе.`);
        return;
      }
      if (elig.reason === "stowed" && elig.stowedId) {
        this._busy = false;
        return await this._installFromKey(`own:${elig.stowedId}`);
      }

      const framePlan = planFrameInstallTransition(liveImplants, entry.name, { actorRace: liveActor.system?.race });
      const replaced = framePlan.toExtract.map(old => splitImplantTitle(old.name).ru);
      for (const w of framePlan.warnings) ui.notifications?.warn(w);

      let baseObj = null;
      if (entry.source === "pack" && entry.uuid) {
        const doc = await fromUuid(entry.uuid);
        if (doc && isImplantItem(doc)) baseObj = doc.toObject();
      } else if (entry.source === "world") {
        const doc = game.items?.get(entry.worldId) || (entry.uuid ? await fromUuid(entry.uuid) : null);
        if (doc && isImplantItem(doc)) baseObj = doc.toObject();
      }
      if (!baseObj && entry.rawData) {
        baseObj = structuredClone(entry.rawData);
      }
      if (!baseObj) {
        const libList = this._implantLibrary || [];
        const fallback = libList.find(d => d.name === entry.name && (d.system?.category || "cybernetic") === entry.category)
          || libList.find(d => d.name === entry.name);
        if (fallback) baseObj = structuredClone(fallback);
      }
      if (!baseObj) return;

      const side = pickFreeBodySide(liveActor.items.contents ?? [...liveActor.items], sysDef);
      const obj = prepareImplantCreationData(baseObj, {
        qualityOverride: this._catQuality,
        side,
        defaultInstalled: sysDef?.defaultInstalled || "",
        canonicalFallback: entry.canonicalDoc || null
      });
      // Сначала получить документ на склад. При отказе прежний фрейм остаётся установлен.
      if (framePlan.toExtract.length) obj.flags[NS][NS_INST] = false;
      const [created] = await liveActor.createEmbeddedDocuments("Item", [obj]);
      if (!created) throw Error("Создание импланта отменено.");
      if (framePlan.toExtract.length) {
        try {
          await activateImplant(liveActor, created, { [`flags.${NS}.${NS_INST}`]: true }, framePlan.toExtract);
        } catch (error) {
          await liveActor.deleteEmbeddedDocuments("Item", [created.id]);
          throw error;
        }
      }
      const qTag = !framePlan.isFrame && QUAL[obj.system?.quality] ? ` · ${QUAL[obj.system.quality]}` : "";
      const repNote = replaced.length ? ` (заменён: ${replaced.join(", ")})` : "";
      await this._ensureScourgeNaturalWeapon(liveActor, created);
      ui.notifications?.info(`Имплантировано: ${entry.ruName}${side ? (side === "left" ? " (Л)" : " (П)") : ""}${qTag}${repNote}`);
      this._scheduleRender();
    } catch (err) {
      console.error("warhammer-dbc | surgeon install:", err);
      ui.notifications?.error("Не удалось установить имплант (см. консоль F12).");
    } finally {
      this._busy = false;
    }
  }

  async _createCustomImplant({ openSheet = false } = {}) {
    if (this._busy) return;
    const actor = this.actor;
    if (!_canEditActor(actor)) return;
    const name = String(this._customDraft.name || "").trim();
    if (!name) {
      ui.notifications?.warn("Укажите название нового импланта.");
      return;
    }
    const sysDef = systemDefById(this._customDraft.systemId) || SYSTEMS[SYSTEMS.length - 1];
    const side = pickFreeBodySide(actor.items.contents ?? [...actor.items], sysDef);

    this._busy = true;
    try {
      const obj = prepareImplantCreationData({
        name,
        type: "implant",
        img: "icons/svg/item-bag.svg",
        system: {
          category: this._customDraft.category || "cybernetic",
          quality: this._customDraft.quality || "common",
          installed: sysDef.defaultInstalled || "",
          effect: String(this._customDraft.effect || "").trim(),
          description: ""
        }
      }, {
        qualityOverride: this._customDraft.quality || "common",
        side,
        defaultInstalled: sysDef.defaultInstalled || ""
      });
      const [created] = await actor.createEmbeddedDocuments("Item", [obj]);
      await this._ensureScourgeNaturalWeapon(actor, created);
      this._customDraft = { ...this._customDraft, name: "", effect: "" };
      this._view = "body";
      ui.notifications?.info(`Создан и установлен имплант: ${name}`);
      if (openSheet && created?.sheet) created.sheet.render(true);
      this.render();
    } catch (err) {
      console.error("warhammer-dbc | surgeon custom implant:", err);
      ui.notifications?.error("Не удалось создать имплант.");
    } finally {
      this._busy = false;
    }
  }

  async _syncAllImplants() {
    if (this._syncing) return;
    const actor = this.actor;
    if (!actor) return;

    this._syncing = true;
    this.render();
    try {
      let packChanged = 0;
      if (game.user?.isGM && typeof game.warhammerDBC?.seed === "function") {
        const report = { ran: 0, changed: 0, errors: 0 };
        await game.warhammerDBC.seed({ only: ["implants"], sync: true, force: true, quiet: true, report });
        packChanged = Number(report.changed) || 0;
      }
      invalidatePack(NS + ".implants");

      let actorUpdated = 0;
      if (_canEditActor(actor) && typeof game.warhammerDBC?.syncActor === "function") {
        const res = await game.warhammerDBC.syncActor(actor, { notify: false });
        actorUpdated = Number(res?.itemsUpdated ?? res?.updated ?? 0) || 0;
      }

      const fresh = await this._loadCatalog();
      const bits = [`каталог: ${fresh.entries.length} импл.`];
      if (packChanged > 0) bits.push(`компендиум обновлён (${packChanged})`);
      if (actorUpdated > 0) bits.push(`лист обновлён (${actorUpdated})`);
      ui.notifications?.info(`Хирургеон синхронизирован — ${bits.join(", ")}.`);
    } catch (err) {
      console.error("warhammer-dbc | surgeon sync:", err);
      ui.notifications?.error("Ошибка синхронизации Хирургеона (см. консоль F12).");
    } finally {
      this._syncing = false;
      if (this.rendered) this.render();
    }
  }

  _applyLiveSearchFilter(el, rawQuery) {
    this._catQuery = String(rawQuery || "");
    const q = this._catQuery.trim().toLowerCase().replace(/ё/g, "е");
    let visible = 0;
    el.querySelectorAll(".wh-surg-card[data-hay]").forEach(card => {
      const hit = !q || (card.dataset.hay || "").includes(q);
      card.classList.toggle("is-hidden", !hit);
      if (hit) visible++;
    });
    const cnt = el.querySelector("[data-surg-cat-count]");
    if (cnt) cnt.textContent = String(visible);
    const empty = el.querySelector(".wh-surg-cat-empty");
    if (empty) empty.classList.toggle("is-hidden", visible > 0);
  }

  activateListeners(html) {
    const el = html[0] ?? html;

    // ── Переключение режимов окна (Схема тела / Каталог / Свой имплант) ──
    el.querySelectorAll("[data-surg-open-catalog]").forEach(btn => btn.addEventListener("click", () => {
      const sys = btn.dataset.surgOpenCatalog || "all";
      const filter = btn.dataset.surgFilter || "all";
      this._catSystem = sys;
      this._catFilter = filter;
      this._view = "catalog";
      this.render();
    }));

    el.querySelectorAll("[data-surg-view]").forEach(btn => btn.addEventListener("click", () => {
      const v = btn.dataset.surgView;
      if (v === "body" || v === "catalog" || v === "custom") {
        this._view = v;
        this.render();
      }
    }));

    el.querySelector("[data-surg-sync]")?.addEventListener("click", () => this._syncAllImplants());

    // ── Режим 1: Схема тела и анатомические слоты ──
    el.querySelectorAll(".wh-surg-slot[data-loci]").forEach(slot => {
      const loci = (slot.dataset.loci || "").split(" ").filter(Boolean);
      const parts = (slot.dataset.parts || "").split(" ").filter(Boolean);
      const set = (on) => {
        loci.forEach(k => {
          el.querySelectorAll(`.bs-mark[data-locus="${k}"], [data-aug-locus="${k}"]`).forEach(m => m.classList.toggle("is-hot", on));
        });
        parts.forEach(k => el.querySelectorAll(`.bs-part[data-loc="${k}"]`).forEach(m => m.classList.toggle("is-hot", on)));
      };
      slot.addEventListener("mouseenter", () => set(true));
      slot.addEventListener("mouseleave", () => set(false));
    });

    el.querySelectorAll(".bs-mark[data-locus]").forEach(m => m.addEventListener("click", () => {
      const slot = [...el.querySelectorAll(".wh-surg-slot[data-loci]")].find(s => s.dataset.loci.split(" ").includes(m.dataset.locus));
      if (!slot) return;
      slot.scrollIntoView({ block: "nearest", behavior: "smooth" });
      slot.classList.add("is-flash");
      setTimeout(() => slot.classList.remove("is-flash"), 900);
    }));

    // Извлечь имплант на склад (с отключением встроенного щита).
    el.querySelectorAll("[data-remove]").forEach(b => b.addEventListener("click", async () => {
      const actor = this.actor;
      if (!_canEditActor(actor)) return;
      const item = actor.items.get(b.dataset.remove);
      if (!item) return;
      await item.unsetFlag(NS, NS_INST);
      const grantedWpns = actor.items.filter(i => i.type === "weapon" && i.flags?.[NS]?.grantedByImplantId === item.id).map(i => i.id);
      if (grantedWpns.length) await actor.deleteEmbeddedDocuments("Item", grantedWpns);
      if (item.system?.shield?.status === "active" || item.system?.shield?.equipped) {
        const shPatch = { "system.shield.status": "inactive", "system.shield.equipped": false };
        if (!item.system.shield.isSpecialRating) shPatch["system.shield.currentRating"] = 0;
        await item.update(shPatch);
      }
      ui.notifications?.info(`Имплант извлечён на склад: ${splitImplantTitle(item.name).ru}`);
      this._scheduleRender();
    }));

    // Сторона Л/П для парных систем.
    el.querySelectorAll("[data-side-btn]").forEach(b => b.addEventListener("click", async () => {
      const actor = this.actor;
      if (!_canEditActor(actor)) return;
      const item = actor.items.get(b.dataset.item);
      if (!item) return;
      const side = b.dataset.sideBtn;
      if (side !== "left" && side !== "right") return;
      const cur = getImplantFlag(item, "bodySide");
      if (cur === side) await item.unsetFlag(NS, "bodySide");
      else await item.setFlag(NS, "bodySide", side);
      this._scheduleRender();
    }));

    // Быстрое переключение визуального пресета механодендрита на 3D Био-Скане.
    el.querySelectorAll("[data-cycle-mech-preset]").forEach(b => b.addEventListener("click", async () => {
      const actor = this.actor;
      if (!_canEditActor(actor)) return;
      const item = actor.items.get(b.dataset.cycleMechPreset);
      if (!item) return;
      const cur = resolveSingleMechadendritePreset({ name: item.name, mechPreset: getImplantFlag(item, "mechPreset") || "" });
      const idx = MECHADENDRITE_PRESET_ORDER.indexOf(cur);
      const next = MECHADENDRITE_PRESET_ORDER[(idx + 1) % MECHADENDRITE_PRESET_ORDER.length];
      await item.setFlag(NS, "mechPreset", next);
      this._scheduleRender();
    }));

    // Быстрое переключение качества установленного импланта по клику на клеймо качества.
    el.querySelectorAll("[data-cycle-quality]").forEach(b => b.addEventListener("click", async () => {
      const actor = this.actor;
      if (!_canEditActor(actor)) return;
      const item = actor.items.get(b.dataset.cycleQuality);
      if (!item) return;
      const cur = String(item.system?.quality || "common").toLowerCase();
      const idx = QUAL_CYCLE.indexOf(cur);
      const next = QUAL_CYCLE[(idx + 1) % QUAL_CYCLE.length];
      await item.update({ "system.quality": next });
      this._scheduleRender();
    }));

    // Открыть лист импланта.
    el.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => {
      this.actor?.items?.get(b.dataset.open)?.sheet?.render(true);
    }));

    // ── Режим 2: Живописный Каталог всех имплантов ──
    const searchInput = el.querySelector("[data-surg-search]");
    if (searchInput) {
      searchInput.addEventListener("input", (ev) => this._applyLiveSearchFilter(el, ev.currentTarget.value));
      if (this._view === "catalog") {
        requestAnimationFrame(() => {
          if (searchInput.isConnected && !this.element?.contains(document.activeElement)) {
            searchInput.focus({ preventScroll: true });
          }
        });
      }
    }
    el.querySelector("[data-surg-search-clear]")?.addEventListener("click", () => {
      if (searchInput) searchInput.value = "";
      this._applyLiveSearchFilter(el, "");
      searchInput?.focus();
    });

    el.querySelectorAll("[data-surg-sys]").forEach(b => b.addEventListener("click", () => {
      this._catSystem = b.dataset.surgSys || "all";
      this.render();
    }));

    el.querySelectorAll("[data-surg-cat]").forEach(b => b.addEventListener("click", () => {
      this._catFilter = b.dataset.surgCat || "all";
      this.render();
    }));

    el.querySelectorAll("[data-surg-qual]").forEach(b => b.addEventListener("click", () => {
      this._catQuality = b.dataset.surgQual || "auto";
      this.render();
    }));

    el.querySelectorAll("[data-surg-install-key]").forEach(b => b.addEventListener("click", async () => {
      if (b.disabled) return;
      await this._installFromKey(b.dataset.surgInstallKey);
    }));

    el.querySelectorAll("[data-surg-expand]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.surgExpand;
      const card = b.closest(".wh-surg-card");
      if (!k || !card) return;
      const on = !card.classList.contains("is-expanded");
      card.classList.toggle("is-expanded", on);
      if (on) this._expandedKeys.add(k);
      else this._expandedKeys.delete(k);
      b.textContent = on ? "Свернуть" : "Подробнее";
    }));

    // ── Режим 3: Кузня своего (кастомного) импланта ──
    el.querySelector("[data-custom-name]")?.addEventListener("input", ev => {
      this._customDraft.name = ev.currentTarget.value;
    });
    el.querySelector("[data-custom-effect]")?.addEventListener("input", ev => {
      this._customDraft.effect = ev.currentTarget.value;
    });
    el.querySelectorAll("[data-custom-sys]").forEach(b => b.addEventListener("click", () => {
      this._customDraft.systemId = b.dataset.customSys;
      el.querySelectorAll("[data-custom-sys]").forEach(x => x.classList.toggle("is-on", x === b));
    }));
    el.querySelectorAll("[data-custom-cat]").forEach(b => b.addEventListener("click", () => {
      this._customDraft.category = b.dataset.customCat;
      el.querySelectorAll("[data-custom-cat]").forEach(x => x.classList.toggle("is-on", x === b));
    }));
    el.querySelectorAll("[data-custom-qual]").forEach(b => b.addEventListener("click", () => {
      this._customDraft.quality = b.dataset.customQual;
      el.querySelectorAll("[data-custom-qual]").forEach(x => x.classList.toggle("is-on", x === b));
    }));
    el.querySelector("[data-custom-create]")?.addEventListener("click", () => this._createCustomImplant({ openSheet: false }));
    el.querySelector("[data-custom-create-open]")?.addEventListener("click", () => this._createCustomImplant({ openSheet: true }));

    if (this._catQuery) this._applyLiveSearchFilter(el, this._catQuery);
  }
}

export function openSurgeon(actor) {
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.find(t => t?.actor)?.actor
    || globalThis.game?.user?.character
    || globalThis.game?.actors?.find?.(a => a.type === "character" && a.hasPlayerOwner);
  if (!target) {
    globalThis.ui?.notifications?.warn?.("Выделите токен персонажа, чтобы открыть Хирургеон.");
    return null;
  }
  const existing = foundry.applications.instances.get(_surgeonWinId(target));
  if (existing) { existing.render({ force: true }); existing.bringToFront?.(); return existing; }
  const app = new SurgeonWindow(target);
  app.render({ force: true });
  return app;
}
