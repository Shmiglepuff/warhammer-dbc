// module/automation/apps/minions/view.mjs
// ApplicationV2 UI для Менеджера Миньонов и Кибермастифов (ленивое создание класса — безопасно в Node.js).

import { actorItems } from "../../core/utils.mjs";
import { canEditActor, actorInstanceKey, sanitizeDomId } from "../../core/actor-access.mjs";
import {
  MASTIFF_NAME_RE,
  docMatchesUuid,
  isSameActorReference,
  linkMatchesDeletedDoc,
  getLinkedMinions,
  linkMinion,
  unlinkMinion,
  setMinionInitiativeSync,
  resolveMinionActor
} from "./links.mjs";
import {
  homeworldMinionLoyaltyBonus,
  validateZagonshchikPackLimits,
  isBeastMinion,
  evaluateExoditeBeastMinions,
  applyExoditeBeastSuppression,
  restoreExoditeBeastSuppression
} from "./rules.mjs";
import { syncPackInitiativeInCombat } from "./initiative.mjs";
import { renderMinionManagerHTML } from "./templates.mjs";

let _MinionManagerClass = null;
const _openManagers = new Map();

async function handleLinkSelectedTokens(owner, renderIfNoHook) {
  if (!canEditActor(owner)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения списка миньонов «${owner.name}».`);
    return;
  }
  const controlled = globalThis.canvas?.tokens?.controlled || [];
  const targets = controlled.filter(t => t?.actor && !isSameActorReference(owner, t.actor.uuid || t.actor.id));
  if (!targets.length) {
    globalThis.ui?.notifications?.warn?.("Выделите на сцене хотя бы один токен миньона (кроме самого хозяина).");
    return;
  }
  let added = 0;
  let denied = false;
  for (const tok of targets) {
    const a = tok.actor;
    const isMastiff = MASTIFF_NAME_RE.test(a.name || "");
    const isBeast = !isMastiff && isBeastMinion(null, a);
    const res = await linkMinion(owner, {
      uuid: a.uuid || `Actor.${a.id}`,
      alias: a.name || "",
      role: isMastiff ? "mastiff" : (isBeast ? "beast" : "minion"),
      initiativeSync: true,
      isMastiff,
      isBeast,
      doc: a
    });
    if (res.ok) added += 1;
    else if (res.reason === "no-permission") { denied = true; break; }
  }
  if (added > 0) { globalThis.ui?.notifications?.info?.(`Привязано миньонов: ${added}.`); renderIfNoHook(); }
  else if (!denied) globalThis.ui?.notifications?.warn?.("Выделенные токены уже привязаны.");
}

async function handleMinionQuickRoll(uuid) {
  const doc = await resolveMinionActor(uuid);
  if (!doc) return;
  if (!canEditActor(doc)) return globalThis.ui?.notifications?.warn?.(`Нет прав для броска от имени «${doc.name || "миньона"}».`);
  const items = actorItems(doc);
  const weapon = items.find(i => i.type === "weapon" && i.system?.equipped) || items.find(i => i.type === "weapon");
  if (weapon && typeof doc.sheet?._showAttackDialog === "function") return doc.sheet._showAttackDialog(weapon);
  const perFallback = (Number(doc.system?.characteristics?.per?.total ?? doc.system?.characteristics?.ws?.total ?? 30) || 30) - 20;
  const awTotal = Number(doc.system?.skills?.awareness?.total ?? perFallback);
  if (typeof doc.sheet?._rollSkill === "function") return doc.sheet._rollSkill("Бдительность", awTotal, "per");
  doc.sheet?.render?.(true);
}

async function handleMinionTarget(uuid, shiftKey) {
  const doc = await resolveMinionActor(uuid);
  const tok = doc?.token?.object || doc?.getActiveTokens?.()?.[0];
  if (!tok) return globalThis.ui?.notifications?.warn?.("Токен этого миньона не найден на текущей сцене.");
  if (shiftKey) tok.setTarget?.(!tok.isTargeted, { releaseOthers: false });
  else { tok.control?.({ releaseOthers: true }); globalThis.canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 250 }); }
}

/** Собрать класс ApplicationV2 для Менеджера Миньонов и Кибермастифов (null вне Foundry). */
export function createMinionManagerClass() {
  const Base = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return null;
  if (_MinionManagerClass) return _MinionManagerClass;

  class MinionManager extends Base {
    static DEFAULT_OPTIONS = {
      id: "wda-minion-manager",
      classes: ["warhammer-dbc", "wda-window", "wda-minion-manager"],
      window: { title: "Менеджер Миньонов и Кибермастифов", resizable: true, icon: "fa-solid fa-paw" },
      position: { width: 780, height: 660 }
    };

    constructor(ownerActor, opts = {}) {
      const ownerKey = actorInstanceKey(ownerActor);
      super({ ...opts, id: ownerKey ? `wda-minions-${sanitizeDomId(ownerKey)}` : "wda-minion-manager" });
      this._owner = ownerActor || null;
      this._ownerKey = ownerKey;
      this._hooks = [];
      this._busy = false;
    }

    async _runAction(controlEl, fn) {
      if (this._busy) return;
      this._busy = true;
      const hasDisabledProp = controlEl != null && "disabled" in controlEl;
      const prevDisabled = hasDisabledProp ? Boolean(controlEl.disabled) : false;
      if (hasDisabledProp) controlEl.disabled = true;
      try {
        await fn();
      } finally {
        this._busy = false;
        if (hasDisabledProp && !prevDisabled) controlEl.disabled = false;
      }
    }

    get title() {
      const name = this._owner?.name ? ` — ${this._owner.name}` : "";
      return `Миньоны и Кибермастифы${name}`;
    }

    _matchesOwner(doc, { isDeleteToken = false } = {}) {
      if (!this._owner || !doc) return false;
      if (isDeleteToken) {
        return Boolean(this._owner.isToken && this._owner.token?.id && doc.id && doc.id === this._owner.token.id);
      }
      const ownerKey = actorInstanceKey(this._owner);
      const docKey = actorInstanceKey(doc);
      if (ownerKey && docKey && ownerKey === docKey) return true;
      const tokActorKey = doc.actor ? actorInstanceKey(doc.actor) : "";
      if (ownerKey && tokActorKey && ownerKey === tokActorKey) return true;
      return Boolean(this._owner.token?.id && doc.id && this._owner.token.id === doc.id);
    }

    _ensureHooks() {
      if (this._hooks.length > 0 || !globalThis.Hooks?.on) return;
      const onActor = (doc) => {
        if (!this.rendered || !this._owner || !doc) return;
        if (this._matchesOwner(doc) || getLinkedMinions(this._owner).some(m => docMatchesUuid(doc, m.uuid))) this.render();
      };
      const onItem = (item) => {
        if (!this.rendered || !this._owner || !item?.parent) return;
        const p = item.parent;
        if (this._matchesOwner(p) || getLinkedMinions(this._owner).some(m => docMatchesUuid(p, m.uuid))) this.render();
      };
      const onDelete = (isDeleteToken) => (doc) => {
        if (!this._owner || !doc) return;
        if (this._matchesOwner(doc, { isDeleteToken })) { this.close(); return; }
        if (getLinkedMinions(this._owner).some(m => linkMatchesDeletedDoc(doc, m.uuid)) && this.rendered) this.render();
      };
      const onCombat = () => { if (this.rendered) this.render(); };
      const H = globalThis.Hooks;
      this._hooks.push(
        ["updateActor", H.on("updateActor", onActor)],
        ["createItem", H.on("createItem", onItem)],
        ["updateItem", H.on("updateItem", onItem)],
        ["deleteItem", H.on("deleteItem", onItem)],
        ["deleteActor", H.on("deleteActor", onDelete(false))],
        ["deleteToken", H.on("deleteToken", onDelete(true))],
        ["updateCombat", H.on("updateCombat", onCombat)],
        ["deleteCombat", H.on("deleteCombat", onCombat)],
        ["updateCombatant", H.on("updateCombatant", onCombat)],
        ["deleteCombatant", H.on("deleteCombatant", onCombat)]
      );
    }

    _cleanupHooks() {
      if (globalThis.Hooks?.off) {
        for (const [name, id] of this._hooks) globalThis.Hooks.off(name, id);
      }
      this._hooks = [];
    }

    _renderIfNoHook() {
      if (this._hooks.length === 0) this.render();
    }

    _onClose(options) {
      this._cleanupHooks();
      const key = this._ownerKey || actorInstanceKey(this._owner);
      if (key) _openManagers.delete(key);
      return super._onClose?.(options);
    }

    async close(options = {}) {
      this._cleanupHooks();
      const key = this._ownerKey || actorInstanceKey(this._owner);
      if (key) _openManagers.delete(key);
      return super.close(options);
    }

    async _renderHTML() {
      this._ensureHooks();
      const owner = this._owner;
      if (!owner) {
        return `<div class="wda-shell"><div class="wda-empty">Выберите токен или актора-хозяина, чтобы открыть Менеджер Миньонов.</div></div>`;
      }
      const editable = canEditActor(owner);
      const links = getLinkedMinions(owner);
      const resolvedPairs = await Promise.all(
        links.map(async link => ({ link, doc: await resolveMinionActor(link.uuid) }))
      );
      const resolvedDocs = resolvedPairs.map(p => p.doc).filter(Boolean);
      const validation = validateZagonshchikPackLimits(owner, links, resolvedDocs);
      const exoditeInfo = evaluateExoditeBeastMinions(owner, links, resolvedDocs);
      const loyaltyBonus = homeworldMinionLoyaltyBonus(owner);
      return renderMinionManagerHTML({
        owner, editable, links, resolvedPairs, validation, exoditeInfo, loyaltyBonus
      });
    }

    _replaceHTML(result, content) {
      const prevScrollTop = content.querySelector(".wda-scroll")?.scrollTop ?? 0;
      content.innerHTML = result;
      const nextScroll = content.querySelector(".wda-scroll");
      if (nextScroll && prevScrollTop > 0) nextScroll.scrollTop = prevScrollTop;
    }

    _onRender() {
      const root = this.element;
      if (!root || !this._owner) return;
      const owner = this._owner;

      root.querySelectorAll("[data-wda-beast-mask]").forEach(btn => {
        btn.addEventListener("click", async () => this._runAction(btn, async () => {
          const doc = await resolveMinionActor(btn.dataset.wdaBeastMask);
          const { askMaskReroll } = await import("../../../elite/beast-mask.mjs");
          if (doc) await askMaskReroll(owner, doc);
        }));
      });
      root.querySelector("[data-wda-link-selected]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await this._runAction(ev.currentTarget, () => handleLinkSelectedTokens(owner, () => this._renderIfNoHook()));
      });
      root.querySelector("[data-wda-sync-init]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await this._runAction(ev.currentTarget, () => syncPackInitiativeInCombat(owner));
      });
      root.querySelectorAll("[data-wda-sync-toggle]").forEach(chk => {
        chk.addEventListener("change", async (ev) => {
          const checked = ev.currentTarget.checked;
          await this._runAction(chk, () => setMinionInitiativeSync(owner, chk.dataset.wdaSyncToggle, checked));
        });
      });
      root.querySelectorAll("[data-wda-minion-unlink]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await this._runAction(btn, async () => {
            await unlinkMinion(owner, btn.dataset.wdaMinionUnlink);
            this._renderIfNoHook();
          });
        });
      });
      root.querySelectorAll("[data-wda-minion-sheet]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          (await resolveMinionActor(btn.dataset.wdaMinionSheet))?.sheet?.render?.({ force: true });
        });
      });
      root.querySelectorAll("[data-wda-minion-target]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await handleMinionTarget(btn.dataset.wdaMinionTarget, ev.shiftKey);
        });
      });
      root.querySelectorAll("[data-wda-minion-roll]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await this._runAction(btn, () => handleMinionQuickRoll(btn.dataset.wdaMinionRoll));
        });
      });
      root.querySelectorAll("[data-wda-exodite-suppress]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await this._runAction(btn, async () => {
            const doc = await resolveMinionActor(btn.dataset.wdaExoditeSuppress);
            if (!doc) return;
            const r = await applyExoditeBeastSuppression(owner, doc);
            if (r.ok && r.removed.length) {
              globalThis.ui?.notifications?.info?.(`Экзодит снял черты у «${doc.name}»: ${r.removed.join(", ")}.`);
              this._renderIfNoHook();
            }
          });
        });
      });
      root.querySelectorAll("[data-wda-exodite-restore]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await this._runAction(btn, async () => {
            const doc = await resolveMinionActor(btn.dataset.wdaExoditeRestore);
            if (!doc) return;
            const r = await restoreExoditeBeastSuppression(doc);
            if (r.ok && r.restored.length) {
              globalThis.ui?.notifications?.info?.(`Восстановлены черты «${doc.name}»: ${r.restored.join(", ")}.`);
              this._renderIfNoHook();
            }
          });
        });
      });
      root.querySelector("[data-wda-close]")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        this.close();
      });
    }
  }

  _MinionManagerClass = MinionManager;
  return _MinionManagerClass;
}

/** Открыть Менеджер Миньонов и Кибермастифов для указанного (или активного) актора. */
export function openMinionManager(ownerActor = null, opts = {}) {
  const target = ownerActor
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    globalThis.ui?.notifications?.warn?.("Выберите токен или назначьте персонажа для открытия Менеджера Миньонов.");
    return null;
  }
  const ManagerClass = createMinionManagerClass();
  if (!ManagerClass) return null;

  const ownerKey = actorInstanceKey(target);
  let inst = ownerKey ? _openManagers.get(ownerKey) : null;
  if (!inst) {
    inst = new ManagerClass(target, opts);
    if (ownerKey) _openManagers.set(ownerKey, inst);
  } else {
    inst._owner = target;
    inst._ownerKey = ownerKey;
  }
  inst.render({ force: true });
  return inst;
}
