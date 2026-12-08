// module/automation/apps/minions/view.mjs
// ApplicationV2 UI для Менеджера Миньонов и Кибермастифов (ленивое создание класса — безопасно в Node.js).

import { esc, clamp, actorItems, getAutoFlag } from "../../core/utils.mjs";
import { canEditActor, actorInstanceKey, sanitizeDomId } from "../../core/actor-access.mjs";
import {
  MASTIFF_NAME_RE,
  ROLE_LABELS,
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
  effectiveMinionLoyalty,
  isActorDead,
  validateZagonshchikPackLimits,
  isBeastMinion,
  getEffectiveMinionTraits,
  evaluateExoditeBeastMinions,
  applyExoditeBeastSuppression,
  restoreExoditeBeastSuppression
} from "./rules.mjs";
import { syncPackInitiativeInCombat } from "./initiative.mjs";

const CONDITION_LABELS = {
  bleeding: "Кровотечение",
  haemorrhaging: "Обескровливание",
  burning: "Горение",
  onFire: "В огне",
  stunned: "Оглушён",
  prone: "Лежит",
  knockedDown: "Сбит с ног",
  pinned: "Подавлен",
  unconscious: "Без сознания",
  helpless: "Беспомощен",
  stupor: "Ступор",
  poisoned: "Отравлен",
  blinded: "Ослеплён",
  deafened: "Оглушён (слух)",
  frenzied: "Ярость",
  grappled: "В захвате",
  addicted: "Зависимость",
  fatigued: "Усталость",
  exhausted: "Истощение",
  fear: "Страх",
  shock: "Шок",
  dead: "Мёртв"
};

const CONDITION_COUNTERS = {
  stunned: { key: "stunnedRounds", suffix: " р." },
  blinded: { key: "blindedRounds", suffix: " р." },
  haemorrhaging: { key: "haemorrhagingLevel", prefix: "ур. " },
  bleeding: { key: "bleedingLevel", prefix: "ур. " },
  burning: { key: "burningLevel", prefix: "ур. " },
  fatigued: { key: "fatiguedLevel", prefix: "ур. " },
  radiation: { key: "radiationLevel", prefix: "ур. " }
};

let _MinionManagerClass = null;
const _openManagers = new Map();

function extractActiveConditions(actor) {
  const conds = actor?.system?.conditions || {};
  const out = [];
  if (isActorDead(actor)) {
    out.push({ key: "dead", label: CONDITION_LABELS.dead });
  }
  for (const [k, v] of Object.entries(conds)) {
    if (k === "dead") continue;
    if (v !== true) continue;
    let label = CONDITION_LABELS[k];
    if (!label) continue;
    const ctr = CONDITION_COUNTERS[k];
    if (ctr) {
      const cnt = Number(conds[ctr.key]) || 0;
      if (cnt > 0) {
        label = `${label} (${ctr.prefix || ""}${cnt}${ctr.suffix || ""})`;
      }
    }
    out.push({ key: k, label });
  }
  return out;
}

/**
 * Собрать класс ApplicationV2 для Менеджера Миньонов и Кибермастифов.
 * Возвращает null вне Foundry VTT (Node-тесты).
 */
export function createMinionManagerClass() {
  const Base = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return null;
  if (_MinionManagerClass) return _MinionManagerClass;

  class MinionManager extends Base {
    static DEFAULT_OPTIONS = {
      id: "wda-minion-manager",
      classes: ["warhammer-dbc", "wda-window", "wda-minion-manager"],
      window: {
        title: "Менеджер Миньонов и Кибермастифов",
        resizable: true,
        icon: "fa-solid fa-paw"
      },
      position: { width: 780, height: 660 }
    };

    constructor(ownerActor, opts = {}) {
      const ownerKey = actorInstanceKey(ownerActor);
      super({ ...opts, id: ownerKey ? `wda-minions-${sanitizeDomId(ownerKey)}` : "wda-minion-manager" });
      this._owner = ownerActor || null;
      this._ownerKey = ownerKey;
      this._hooks = [];
    }

    get title() {
      const name = this._owner?.name ? ` — ${this._owner.name}` : "";
      return `Миньоны и Кибермастифы${name}`;
    }

    _matchesOwner(doc, { isDeleteToken = false } = {}) {
      if (!this._owner || !doc) return false;
      if (isDeleteToken) {
        return Boolean(
          this._owner.isToken
          && this._owner.token?.id
          && doc.id
          && doc.id === this._owner.token.id
        );
      }
      const ownerKey = actorInstanceKey(this._owner);
      const docKey = actorInstanceKey(doc);
      if (ownerKey && docKey && ownerKey === docKey) return true;
      const tokActorKey = doc.actor ? actorInstanceKey(doc.actor) : "";
      if (ownerKey && tokActorKey && ownerKey === tokActorKey) return true;
      if (this._owner.token?.id && doc.id && this._owner.token.id === doc.id) return true;
      return false;
    }

    _ensureHooks() {
      if (this._hooks.length > 0 || !globalThis.Hooks?.on) return;

      const onActor = (doc) => {
        if (!this.rendered || !this._owner || !doc) return;
        if (this._matchesOwner(doc)) {
          this.render();
          return;
        }
        const linked = getLinkedMinions(this._owner);
        if (linked.some(m => docMatchesUuid(doc, m.uuid))) {
          this.render();
        }
      };

      const onItem = (item) => {
        if (!this.rendered || !this._owner || !item?.parent) return;
        const parent = item.parent;
        if (this._matchesOwner(parent)) {
          this.render();
          return;
        }
        const linked = getLinkedMinions(this._owner);
        if (linked.some(m => docMatchesUuid(parent, m.uuid))) {
          this.render();
        }
      };

      // Глобальный хук pruneDeletedMinionLinks отвечает за запись флага при удалении;
      // окно лишь закрывается (при удалении хозяина) или перерисовывается (без конкурентного setFlag).
      const onDeleteActor = (doc) => {
        if (!this._owner || !doc) return;
        if (this._matchesOwner(doc)) {
          this.close();
          return;
        }
        const linked = getLinkedMinions(this._owner);
        if (linked.some(m => linkMatchesDeletedDoc(doc, m.uuid))) {
          if (this.rendered) this.render();
        }
      };

      const onDeleteToken = (doc) => {
        if (!this._owner || !doc) return;
        if (this._matchesOwner(doc, { isDeleteToken: true })) {
          this.close();
          return;
        }
        const linked = getLinkedMinions(this._owner);
        if (linked.some(m => linkMatchesDeletedDoc(doc, m.uuid))) {
          if (this.rendered) this.render();
        }
      };

      const onCombat = () => { if (this.rendered) this.render(); };

      this._hooks.push(["updateActor", globalThis.Hooks.on("updateActor", onActor)]);
      this._hooks.push(["createItem", globalThis.Hooks.on("createItem", onItem)]);
      this._hooks.push(["updateItem", globalThis.Hooks.on("updateItem", onItem)]);
      this._hooks.push(["deleteItem", globalThis.Hooks.on("deleteItem", onItem)]);
      this._hooks.push(["deleteActor", globalThis.Hooks.on("deleteActor", onDeleteActor)]);
      this._hooks.push(["deleteToken", globalThis.Hooks.on("deleteToken", onDeleteToken)]);
      this._hooks.push(["updateCombat", globalThis.Hooks.on("updateCombat", onCombat)]);
      this._hooks.push(["deleteCombat", globalThis.Hooks.on("deleteCombat", onCombat)]);
      this._hooks.push(["updateCombatant", globalThis.Hooks.on("updateCombatant", onCombat)]);
      this._hooks.push(["deleteCombatant", globalThis.Hooks.on("deleteCombatant", onCombat)]);
    }

    _cleanupHooks() {
      if (globalThis.Hooks?.off) {
        for (const [name, id] of this._hooks) {
          globalThis.Hooks.off(name, id);
        }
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

      const highbornBannerHtml = loyaltyBonus > 0 ? `
        <section class="wda-panel wda-pack-status wda-highborn-loyalty">
          <div class="wda-caps-grid">
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Привычка к власти (Знать)</span>
              <strong class="wda-cap-val">+${esc(loyaltyBonus)} к Лояльности всех миньонов</strong>
            </div>
          </div>
        </section>` : "";

      const exoditeBannerHtml = exoditeInfo.isExodite ? `
        <section class="wda-panel wda-pack-status wda-exodite-beasts">
          <div class="wda-caps-grid">
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Звери Экзодита (+P.b×2, без Inf)</span>
              <strong class="wda-cap-val ${exoditeInfo.activeBeasts > exoditeInfo.maxBeastSlots ? "is-danger" : ""}">${esc(exoditeInfo.activeBeasts)} / ${esc(exoditeInfo.maxBeastSlots)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Обучение командам (P.b×3)</span>
              <strong class="wda-cap-val">до ${esc(exoditeInfo.maxTrainableBeasts)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Bestial / Stampede</span>
              <strong class="wda-cap-val">${exoditeInfo.ownerOnBattlefield ? "Сняты на поле боя" : "Неактивно (вне боя)"}</strong>
            </div>
          </div>
          ${exoditeInfo.errors.map(err => `
            <div class="wda-validation-banner is-error">
              <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
              <span>${esc(err.message)}</span>
            </div>`).join("")}
          ${exoditeInfo.suppressedTraits.length ? `
            <div class="wda-validation-banner is-warn">
              <i class="fa-solid fa-paw" aria-hidden="true"></i>
              <span>Экзодит подавляет Bestial / Stampede у зверей: ${esc(exoditeInfo.suppressedTraits.map(t => `${t.minionName}: ${t.traitName}`).join("; "))}.</span>
            </div>` : ""}
        </section>` : "";

      const showPackBanner = validation.isZagonshchik || validation.activeMastiffs > 0 || validation.errors.length > 0 || validation.warnings.length > 0;
      const alertsHtml = showPackBanner ? `
        <section class="wda-panel wda-pack-status">
          <div class="wda-caps-grid">
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Активные мастифы</span>
              <strong class="wda-cap-val ${validation.activeMastiffs > validation.maxActiveMastiffs ? "is-danger" : ""}">${esc(validation.activeMastiffs)} / ${esc(validation.maxActiveMastiffs)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Реакции стаи</span>
              <strong class="wda-cap-val">≤ ${esc(validation.packReactionCap)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Триангуляция (Размер)</span>
              <strong class="wda-cap-val">${validation.triangulationMaxSize > 0 ? `≤ ${esc(validation.triangulationMaxSize)}` : "—"}</strong>
            </div>
          </div>
          ${validation.errors.map(err => `
            <div class="wda-validation-banner is-error">
              <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
              <span>${esc(err.message)}</span>
            </div>`).join("")}
          ${validation.warnings.map(warn => `
            <div class="wda-validation-banner is-warn">
              <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
              <span>${esc(warn.message)}</span>
            </div>`).join("")}
        </section>` : "";

      const cardsHtml = resolvedPairs.length
        ? resolvedPairs.map(({ link, doc }) => {
            const displayName = doc?.name || link.alias || "(недоступный актор)";
            const img = doc?.img || "icons/svg/mystery-man.svg";
            const wCur = Number(doc?.system?.wounds?.value ?? 0);
            const wMax = Math.max(1, Number(doc?.system?.wounds?.max ?? 1));
            const crit = Number(doc?.system?.wounds?.critical ?? (wCur < 0 ? Math.abs(wCur) : 0));
            const hpPct = clamp(Math.round((Math.max(0, wCur) / wMax) * 100), 0, 100);
            const hpState = hpPct <= 25 || crit > 0 ? "is-crit" : (hpPct <= 55 ? "is-warn" : "is-ok");
            const conds = extractActiveConditions(doc);
            const roleLabel = ROLE_LABELS[link.role] || link.role;
            const canRollMinion = Boolean(doc) && canEditActor(doc);
            const beastSupp = (exoditeInfo.ownerOnBattlefield && doc && isBeastMinion(link, doc))
              ? getEffectiveMinionTraits(owner, doc).suppressed
              : [];
            const savedSuppressedItems = doc ? getAutoFlag(doc, "exoditeSuppressedItems") : null;
            const hasSavedSuppressed = Array.isArray(savedSuppressedItems) && savedSuppressedItems.length > 0;
            const loy = loyaltyBonus > 0 ? effectiveMinionLoyalty(owner, doc) : null;

            return `
              <article class="wda-minion-card ${link.isMastiff ? "is-mastiff" : ""}" data-minion-uuid="${esc(link.uuid)}">
                <img class="wda-minion-avatar" src="${esc(img)}" alt="${esc(displayName)}">
                <div class="wda-minion-main">
                  <div class="wda-minion-head">
                    <strong class="wda-minion-name">${esc(displayName)}</strong>
                    <span class="wda-role-badge ${link.isMastiff ? "is-mastiff" : ""}">${esc(roleLabel)}</span>
                    ${loy ? `<span class="wda-role-badge" title="Привычка к власти (Знать): +${esc(loyaltyBonus)} к Лояльности">Лояльность ${esc(loy.total)} (+${esc(loyaltyBonus)})</span>` : ""}
                    ${exoditeInfo.ownerOnBattlefield && isBeastMinion(link, doc) ? `<span class="wda-role-badge">Без Bestial/Stampede</span>` : ""}
                    <label class="wda-sync-toggle" title="Синхронизировать инициативу сразу после хозяина">
                      <input type="checkbox" data-wda-sync-toggle="${esc(link.uuid)}" ${link.initiativeSync ? "checked" : ""} ${!editable ? "disabled" : ""}>
                      <span>Иниц.</span>
                    </label>
                  </div>
                  <div class="wda-hp-wrap">
                    <div class="wda-hp-bar">
                      <div class="wda-hp-fill ${hpState}" style="width:${hpPct}%"></div>
                    </div>
                    <span class="wda-hp-text">Раны: <strong>${esc(wCur)} / ${esc(wMax)}</strong>${crit > 0 ? ` · <span class="wda-crit-text">Крит ${esc(crit)}</span>` : ""}</span>
                  </div>
                  <div class="wda-cond-badges">
                    ${conds.length
                      ? conds.map(c => `<span class="wda-cond-badge">${esc(c.label)}</span>`).join("")
                      : `<span class="wda-muted">Без активных состояний</span>`}
                  </div>
                </div>
                <div class="wda-minion-actions">
                  ${beastSupp.length && canRollMinion ? `<button type="button" class="wda-btn wda-btn-sm" data-wda-exodite-suppress="${esc(link.uuid)}" title="Снять Bestial / Stampede (черта Экзодита)"><i class="fa-solid fa-paw" aria-hidden="true"></i> Снять Bestial/Stampede</button>` : ""}
                  ${hasSavedSuppressed && canRollMinion ? `<button type="button" class="wda-btn wda-btn-sm" data-wda-exodite-restore="${esc(link.uuid)}" title="Восстановить ранее снятые черты Bestial / Stampede"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Вернуть черты</button>` : ""}
                  <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-roll="${esc(link.uuid)}" title="Быстрый бросок атаки / Бдительности" ${!canRollMinion ? "disabled" : ""}>
                    <i class="fa-solid fa-dice-d20" aria-hidden="true"></i> Бросок
                  </button>
                  <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-target="${esc(link.uuid)}" title="Выбрать / сфокусировать токен" ${!doc ? "disabled" : ""}>
                    <i class="fa-solid fa-crosshairs" aria-hidden="true"></i> Токен
                  </button>
                  <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-sheet="${esc(link.uuid)}" title="Открыть лист актора" ${!doc ? "disabled" : ""}>
                    <i class="fa-solid fa-id-card" aria-hidden="true"></i> Лист
                  </button>
                  <button type="button" class="wda-btn wda-btn-sm wda-btn-danger" data-wda-minion-unlink="${esc(link.uuid)}" title="Отвязать миньона" ${!editable ? "disabled" : ""}>
                    <i class="fa-solid fa-link-slash" aria-hidden="true"></i>
                  </button>
                </div>
              </article>`;
          }).join("")
        : `<div class="wda-empty">Пока нет привязанных миньонов. Выделите токен миньона на сцене и нажмите «Привязать выделенный токен».</div>`;

      return `
        <div class="wda-shell wda-theme-arbites">
          <header class="wda-header">
            <div class="wda-title-block">
              <div class="wda-title-main">
                <i class="fa-solid fa-paw" aria-hidden="true"></i>
                <span>Тактическая Консоль Стаи</span>
                <span class="wda-actor-chip">${esc(owner.name)}</span>
              </div>
              <div class="wda-subtitle">Привязано миньонов: ${esc(links.length)}${validation.isZagonshchik ? " · Режим «Загонщик» (Option B)" : ""}${!editable ? " · только чтение" : ""}</div>
            </div>
            <div class="wda-header-actions">
              <button type="button" class="wda-btn wda-btn-accent" data-wda-link-selected ${!editable ? "disabled" : ""}>
                <i class="fa-solid fa-link" aria-hidden="true"></i> Привязать выделенный токен
              </button>
              <button type="button" class="wda-btn" data-wda-sync-init ${!editable ? "disabled" : ""}>
                <i class="fa-solid fa-stopwatch" aria-hidden="true"></i> Синхронизировать Инициативу
              </button>
            </div>
          </header>

          <div class="wda-scroll">
            ${highbornBannerHtml}
            ${exoditeBannerHtml}
            ${alertsHtml}
            <section class="wda-minion-list">
              ${cardsHtml}
            </section>
          </div>

          <footer class="wda-footer">
            <span class="wda-footer-hint">Миньоны с галочкой «Иниц.» получают инициативу сразу после хозяина (−0.01).</span>
            <button type="button" class="wda-btn" data-wda-close>Закрыть</button>
          </footer>
        </div>`;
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

      root.querySelector("[data-wda-link-selected]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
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
          if (res.ok) {
            added += 1;
          } else if (res.reason === "no-permission") {
            denied = true;
            break;
          }
        }
        if (added > 0) {
          globalThis.ui?.notifications?.info?.(`Привязано миньонов: ${added}.`);
          this._renderIfNoHook();
        } else if (!denied) {
          globalThis.ui?.notifications?.warn?.("Выделенные токены уже привязаны.");
        }
      });

      root.querySelector("[data-wda-sync-init]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await syncPackInitiativeInCombat(owner);
      });

      root.querySelectorAll("[data-wda-sync-toggle]").forEach(chk => {
        chk.addEventListener("change", async (ev) => {
          await setMinionInitiativeSync(owner, chk.dataset.wdaSyncToggle, ev.currentTarget.checked);
        });
      });

      root.querySelectorAll("[data-wda-minion-unlink]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await unlinkMinion(owner, btn.dataset.wdaMinionUnlink);
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-minion-sheet]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaMinionSheet);
          doc?.sheet?.render?.(true);
        });
      });

      root.querySelectorAll("[data-wda-minion-target]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaMinionTarget);
          const tok = doc?.token?.object || doc?.getActiveTokens?.()?.[0];
          if (!tok) {
            globalThis.ui?.notifications?.warn?.("Токен этого миньона не найден на текущей сцене.");
            return;
          }
          if (ev.shiftKey) {
            tok.setTarget?.(!tok.isTargeted, { releaseOthers: false });
          } else {
            tok.control?.({ releaseOthers: true });
            globalThis.canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 250 });
          }
        });
      });

      root.querySelectorAll("[data-wda-minion-roll]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaMinionRoll);
          if (!doc) return;
          if (!canEditActor(doc)) {
            globalThis.ui?.notifications?.warn?.(`Нет прав для броска от имени «${doc.name || "миньона"}».`);
            return;
          }
          const weapon = actorItems(doc).find(i => i.type === "weapon" && i.system?.equipped)
            || actorItems(doc).find(i => i.type === "weapon");
          if (weapon && typeof doc.sheet?._showAttackDialog === "function") {
            doc.sheet._showAttackDialog(weapon);
            return;
          }
          const perFallback = (Number(doc.system?.characteristics?.per?.total ?? doc.system?.characteristics?.ws?.total ?? 30) || 30) - 20;
          const awTotal = Number(doc.system?.skills?.awareness?.total ?? perFallback);
          if (typeof doc.sheet?._rollSkill === "function") {
            doc.sheet._rollSkill("Бдительность", awTotal, "per");
            return;
          }
          doc.sheet?.render?.(true);
        });
      });

      root.querySelectorAll("[data-wda-exodite-suppress]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaExoditeSuppress);
          if (!doc) return;
          const r = await applyExoditeBeastSuppression(owner, doc);
          if (r.ok && r.removed.length) {
            globalThis.ui?.notifications?.info?.(`Экзодит снял черты у «${doc.name}»: ${r.removed.join(", ")}.`);
            this._renderIfNoHook();
          }
        });
      });

      root.querySelectorAll("[data-wda-exodite-restore]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaExoditeRestore);
          if (!doc) return;
          const r = await restoreExoditeBeastSuppression(doc);
          if (r.ok && r.restored.length) {
            globalThis.ui?.notifications?.info?.(`Восстановлены черты «${doc.name}»: ${r.restored.join(", ")}.`);
            this._renderIfNoHook();
          }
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

/**
 * Открыть Менеджер Миньонов и Кибермастифов для указанного (или активного) актора.
 */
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
