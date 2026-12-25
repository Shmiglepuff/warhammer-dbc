// module/sheets/actor-sheet-runtime.mjs
// Вспомогательные модули рантайма листа персонажа: нормализация отправки формы,
// перетаскивание, темы, контроллер поповера Очков Судьбы/Бесчестия и ленивые миксины.

import { hasChaosPactElite } from "../automation/apps/elite-hub/sheet-panel.mjs";
import { isAeldariBranch } from "../constants/aeldari-branches.mjs";
import { stampQualityOriginFlags } from "../constants/quality.mjs";
import { XENO_THEMES, applyMixins } from "./character/shared.mjs";
import { handleSheetActorDrop } from "./character/listeners/minions.mjs";

/** Нормализует расу/подрасу/мировоззрение перед отправкой формы листа. */
export function normalizeSubmitRaceData(actor, submitData) {
  let nextSub = undefined;
  if (!submitData || typeof submitData !== "object") return { nextSub };
  const hasFlat = Object.prototype.hasOwnProperty.call(submitData, "system.race");
  const useFlat = hasFlat || Object.keys(submitData).some(k => k.includes("."));
  const setField = (path, val) => {
    if (useFlat) submitData[path] = val;
    else foundry.utils.setProperty(submitData, path, val);
  };
  const getField = (path) => (
    Object.prototype.hasOwnProperty.call(submitData, path)
      ? submitData[path]
      : foundry.utils.getProperty(submitData, path)
  );
  const prevRace = actor.system?.race;
  const nextRace = hasFlat ? submitData["system.race"] : foundry.utils.getProperty(submitData, "system.race");
  if (nextRace !== undefined && nextRace !== prevRace) {
    setField("system.subrace", "");
    if (isAeldariBranch(nextRace)) {
      setField("system.alignment", "");
      setField("system.virtue", "");
      setField("system.possessed", false);
      if (!hasChaosPactElite(actor)) setField("system.patronGod", "");
    } else if (isAeldariBranch(prevRace) && !getField("system.alignment")) {
      setField("system.alignment", "loyalist");
    }
  } else if (isAeldariBranch(prevRace) && actor.system?.alignment) {
    setField("system.alignment", "");
  }
  const hasSubFlat = Object.prototype.hasOwnProperty.call(submitData, "system.subrace");
  const rawSub = hasSubFlat ? submitData["system.subrace"] : foundry.utils.getProperty(submitData, "system.subrace");
  if (rawSub !== undefined) nextSub = String(rawSub || "");
  return { nextSub };
}

/** Обработка перетаскивания Item на лист персонажа (включая штамп качества и покупку Руны Сигиллита). */
export async function handleSheetDropItem(sheet, _event, data) {
  if (!sheet.document || sheet.document.documentName !== "Actor" || !sheet.document.isOwner) return false;
  const ItemCls = globalThis.Item;
  if (typeof ItemCls?.fromDropData !== "function") return false;
  const item = await ItemCls.fromDropData(data);
  if (!item) return false;
  if (item.parent?.uuid && item.parent.uuid === sheet.document.uuid) return false;
  const obj = item.toObject();
  delete obj._id;
  delete obj.folder;
  delete obj.sort;
  stampQualityOriginFlags(item, obj);
  if (obj.type === "psychicPower") {
    const { promptSigillitePsyPurchase } = await import("./character/psy-dialog.mjs");
    const ok = await promptSigillitePsyPurchase(sheet.actor, obj, item);
    if (ok === false) return false;
  }
  return sheet.document.createEmbeddedDocuments("Item", [obj]);
}

/** Обработка перетаскивания Actor на лист персонажа (связи или свита). */
export async function handleSheetDropActor(sheet, event, data) {
  if (sheet.actor?.type === "character") {
    const target = event?.target instanceof Element ? event.target : null;
    const onRelationsZone = Boolean(
      target?.closest?.("[data-relations-drop], .rel-tab, .sheet-tabs a.rel-open-graph, .sheet-tabs a[data-tab='relations']")
      || sheet._legacyTabs?.primary === "relations"
    );
    if (onRelationsZone) {
      const { handleRelationsActorDrop } = await import("./character/listeners/relations.mjs");
      if (await handleRelationsActorDrop(sheet, event, data)) return true;
    }
  }
  return handleSheetActorDrop(sheet, event, data);
}

/** Определение единственного другого актора-цели по нацеленным/выделенным токенам. */
export function resolveOtherTargetActor(sheet) {
  const targets = [...(game.user.targets ?? [])];
  let candidates = targets.length ? targets : [...(canvas.tokens?.controlled ?? [])];
  candidates = candidates.filter(t => {
    const a = t.actor ?? t.document?.actor;
    return a && a.id !== sheet.actor.id;
  });

  if (candidates.length === 0) {
    ui.notifications.warn("🎯 Нацельтесь на токен цели (или выделите его), чтобы применить препарат на другом.");
    return null;
  }
  if (candidates.length > 1) {
    ui.notifications.warn("🎯 Выберите ровно одну цель (один нацеленный/выделенный токен).");
    return null;
  }
  const actor = candidates[0].actor ?? candidates[0].document?.actor;
  if (!actor) {
    ui.notifications.warn("Не удалось определить актора цели.");
    return null;
  }
  return actor;
}

/** Выставляет CSS-классы фракции/расы/бога для не-character листов. */
export function applySheetThemeClasses(sheet) {
  const root = sheet.element;
  if (!root?.classList) return;
  const sys = sheet.actor.system;
  const cls = sys.isTechpriest ? "techpriest" : (sys.isPsyker ? "psyker" : "adept");
  for (const c of [...root.classList]) if (/^wh-(align|race|class|god)-/.test(c) || c === "wh-themed") root.classList.remove(c);
  if (sheet.actor.type === "character") return;
  root.classList.add(`wh-align-${sys.alignment || "loyalist"}`, `wh-race-${sys.race || "none"}`, `wh-class-${cls}`);
  const god = ["daemon", "demonPrince"].includes(sheet.actor.type) ? (sys.allegiance || "undivided")
    : (sys.alignment === "heretic" ? (sys.patronGod || "undivided") : "");
  if (god) root.classList.add(`wh-god-${god}`);
  if (god || XENO_THEMES.has(sys.race)) root.classList.add("wh-themed");
}

/** Снимает глобальные обработчики закрытия поповера Очков Судьбы / Бесчестия. */
export function cleanupFatePopover(sheet) {
  if (sheet._fateDocClick) {
    document.removeEventListener("pointerdown", sheet._fateDocClick, true);
    sheet._fateDocClick = null;
  }
  if (sheet._fateDocKey) {
    document.removeEventListener("keydown", sheet._fateDocKey, true);
    sheet._fateDocKey = null;
  }
}

/** Синхронизирует состояние открытости и активной вкладки поповера Очков Судьбы в DOM. */
export function syncFatePopoverDom(sheet) {
  const root = sheet.element instanceof HTMLElement ? sheet.element : null;
  if (!root) return;
  const pop = root.querySelector("[data-fate-popover]");
  if (!pop) return;
  const open = Boolean(sheet._fateMenuOpen);
  pop.classList.toggle("is-open", open);
  const panels = pop.querySelectorAll("[data-fate-panel]");
  if (!panels.length) {
    sheet._fateMenuTab = "primary";
  } else if (![...panels].some(p => p.dataset.fatePanel === sheet._fateMenuTab)) {
    sheet._fateMenuTab = panels[0].dataset.fatePanel || "primary";
  }
  const tab = sheet._fateMenuTab || "primary";
  panels.forEach(p => {
    p.hidden = p.dataset.fatePanel !== tab;
  });
  pop.querySelectorAll("[data-fate-tab]").forEach(b => {
    b.classList.toggle("is-active", b.dataset.fateTab === tab);
  });
  root.querySelectorAll("[data-fate-menu-toggle]").forEach(btn => {
    const targetTab = btn.dataset.fateMenuToggle || "primary";
    const active = open && (!panels.length || targetTab === tab);
    btn.setAttribute("aria-expanded", active ? "true" : "false");
    btn.classList.toggle("is-open", active);
    btn.closest(".cg-meter")?.classList.toggle("is-menu-open", active);
  });
}

/** Навешивает обработчики переключения и закрытия поповера Очков Судьбы / Бесчестия / Боли / Мёртвого Могущества. */
export function bindFatePopover(sheet, html) {
  cleanupFatePopover(sheet);
  const root = sheet.element instanceof HTMLElement ? sheet.element : (html?.[0] || null);
  const pop = root?.querySelector?.("[data-fate-popover]");
  if (!root || !pop) return;

  const toggle = (tabKey) => {
    const nextTab = tabKey || "primary";
    const hasMulti = Boolean(pop.querySelector("[data-fate-panel]"));
    if (sheet._fateMenuOpen && (!hasMulti || sheet._fateMenuTab === nextTab)) {
      sheet._fateMenuOpen = false;
    } else {
      sheet._fateMenuTab = nextTab;
      sheet._fateMenuOpen = true;
    }
    syncFatePopoverDom(sheet);
  };

  html.find("[data-fate-menu-toggle]").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    toggle(ev.currentTarget.dataset.fateMenuToggle);
  });
  // Клик по самой карточке Очков Судьбы / Боли / Мёртвого Могущества в шапке (кроме input и кнопок-свечей)
  html.find(".cg-meter.has-fate-menu").on("click", ev => {
    if (ev.target.closest("input, select, textarea, button, a")) return;
    const trig = ev.currentTarget.querySelector("[data-fate-menu-toggle]");
    if (trig) {
      ev.preventDefault();
      ev.stopPropagation();
      toggle(trig.dataset.fateMenuToggle);
    }
  });
  html.find("[data-fate-menu-close]").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    sheet._fateMenuOpen = false;
    syncFatePopoverDom(sheet);
  });
  html.find("[data-fate-tab]").on("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    sheet._fateMenuTab = ev.currentTarget.dataset.fateTab || "primary";
    sheet._fateMenuOpen = true;
    syncFatePopoverDom(sheet);
  });
  html.find(".loy-fate").on("click", () => {
    sheet._fateMenuOpen = false;
    syncFatePopoverDom(sheet);
  });

  sheet._fateDocClick = ev => {
    if (!sheet._fateMenuOpen) return;
    if (!pop.isConnected) { cleanupFatePopover(sheet); return; }
    if (pop.contains(ev.target)) return;
    if (ev.target?.closest?.("[data-fate-menu-toggle], .cg-meter.has-fate-menu")) return;
    sheet._fateMenuOpen = false;
    syncFatePopoverDom(sheet);
  };
  sheet._fateDocKey = ev => {
    if (ev.key === "Escape" && sheet._fateMenuOpen) {
      sheet._fateMenuOpen = false;
      syncFatePopoverDom(sheet);
    }
  };
  document.addEventListener("pointerdown", sheet._fateDocClick, true);
  document.addEventListener("keydown", sheet._fateDocKey, true);
  syncFatePopoverDom(sheet);
}

/** Ленивая подгрузка тяжёлых модальных миксинов (~420 КБ + CreationMixin ≈ 1.4 МБ) на прототип листа персонажа. */
export function installCharacterLazyMixins(SheetClass) {
  const installLazy = (ensureName, loader, methods) => {
    let promise = null;
    SheetClass.prototype[ensureName] = function () {
      if (!promise) {
        promise = loader().then(Mixins => {
          applyMixins(SheetClass, Array.isArray(Mixins) ? Mixins : [Mixins]);
        }).catch(err => {
          promise = null;
          throw err;
        });
      }
      return promise;
    };
    for (const method of methods) {
      const stub = async function (...args) {
        await this[ensureName]();
        if (this[method] === stub) {
          throw new Error(`warhammer-dbc | lazy mixin ${ensureName} did not define ${method}`);
        }
        return this[method](...args);
      };
      SheetClass.prototype[method] = stub;
    }
  };

  installLazy("_ensureAttackMixin", () => import("./character/attack.mjs").then(m => m.AttackMixin), [
    "_showAttackDialog", "_showAttackDialogWithTechnique", "_showAttackDialogNoWeapon"
  ]);
  installLazy("_ensurePsyMixin", () => import("./character/psy.mjs").then(m => m.PsyMixin), [
    "_showManifestDialog", "_executePsychotest", "_rollPsyniscience", "_rollPsyWpTest", "_postPsyPowerChat"
  ]);
  installLazy("_ensureTechMixin", () => import("./character/tech.mjs").then(m => m.TechMixin), [
    "_activateTechMiracle", "_postTechMiracleChat"
  ]);
  installLazy("_ensureEliteMixin", () => import("./character/elite.mjs").then(m => m.EliteMixin), [
    "_showElitePicker", "_haemStep", "_haemToggleTrait", "_haemRank"
  ]);
  installLazy("_ensurePickersMixin", () => import("./character/pickers.mjs").then(m => m.PickerMixin), [
    "_createTraitsFromList", "_createTalentsFromList", "_buildStartingTalentPlan", "_applyStartingTalents",
    "_openItemPicker", "_promptDynamicAptTalent", "_promptTalentChoices", "_openGearPicker",
    "_grantMechanicusImplants", "_grantSkitariiWarPlate"
  ]);
  installLazy("_ensureEliteBecomeMixin", () => import("./character/elite-become.mjs").then(m => m.EliteBecomeMixin), [
    "_becomeElite", "_setEliteName", "_revokeElite", "_applyElite", "_eliteTraitData"
  ]);
  installLazy("_ensureSanityMixin", () => import("./character/sanity.mjs").then(m => m.SanityMixin), [
    "_rollFear", "_rollTrauma", "_rollDisorder", "_createDisorderItem", "_addDisorderDialog",
    "_rollDisorderTest", "_postFearMsg"
  ]);
  installLazy("_ensureMutationMixin", () => import("./character/mutations.mjs").then(m => m.MutationMixin), [
    "_rollMutation", "_openMutationPicker", "_rollGodGift"
  ]);
  installLazy("_ensurePossessionMixin", () => import("./character/possession.mjs").then(m => m.PossessionMixin), [
    "_toggleManifest"
  ]);
  installLazy("_ensureHealingMixin", () => import("./character/healing.mjs").then(m => m.HealingMixin), [
    "_showHealingDialog", "_applyHealing", "_painChatMsg", "_painChange", "_painSoulBurn"
  ]);
  installLazy("_ensureDrugMixin", () => import("./character/drugs.mjs").then(m => m.DrugMixin), [
    "_rollAddictionTest", "_applyDrug", "_triggerAfterEffect"
  ]);
  installLazy("_ensureDialogMixin", () => import("./character/dialogs.mjs").then(m => m.DialogMixin), [
    "_showAddItemDialog", "_showRenameDialog", "_addGroupSkill"
  ]);
  installLazy("_ensureFatigueMixin", () => import("./character/fatigue.mjs").then(m => m.FatigueMixin), [
    "_addFatigue", "_removeFatigue", "_fatiguePeriodRest", "_fatigueSleep", "_showAddConditionDialog"
  ]);
  installLazy("_ensurePowerMixin", () => import("./character/powers.mjs").then(m => m.PowerMixin), [
    "_activateNavigatorPower", "_techGenResource", "_activateFaithMiracle", "_activateFaithPrayer"
  ]);

  // Ленивая подгрузка CreationMixin (creation/* + archetypes + chargen/constants ≈ 1.4 МБ):
  // при первом вызове любого асинхронного метода мастера или смены расы/легиона миксин
  // устанавливается на прототип WarhammerCharacterSheet навсегда (вместе с PickerMixin).
  let creationMixinPromise = null;
  SheetClass.prototype._ensureCreationMixin = function _ensureCreationMixin() {
    if (!creationMixinPromise) {
      creationMixinPromise = Promise.all([
        this._ensurePickersMixin(),
        import("./character/creation.mjs")
      ]).then(([, { CreationMixin }]) => {
        applyMixins(SheetClass, [CreationMixin]);
      }).catch(err => {
        creationMixinPromise = null;
        throw err;
      });
    }
    return creationMixinPromise;
  };
  for (const method of [
    "_showCreationWizard",
    "_applyCreation",
    "_applyAstartesRace",
    "_syncGeneOrganItems",
    "_applyYnnari",
    "_applyHarlequin",
    "_applyLegion",
    "_grantCreationSkills"
  ]) {
    const stub = async function (...args) {
      await this._ensureCreationMixin();
      if (this[method] === stub) {
        throw new Error(`warhammer-dbc | CreationMixin did not define ${method}`);
      }
      return this[method](...args);
    };
    SheetClass.prototype[method] = stub;
  }
}
