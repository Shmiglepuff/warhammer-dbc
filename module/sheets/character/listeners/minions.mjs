// module/sheets/character/listeners/minions.mjs
// Слушатели подвкладки «Свита и Миньоны» в листе персонажа:
// Drag-and-Drop Актёра/Токена, выбор из Актёров мира, привязка выделенных токенов,
// добавление свиты в бой + синхронизация инициативы, быстрые действия по карточкам.

import { esc } from "../../../helpers/html.mjs";
import {
  ROLE_LABELS,
  getLinkedMinions,
  linkMinion,
  unlinkMinion,
  setMinionInitiativeSync,
  setMinionRole,
  resolveMinionActor,
  MASTIFF_NAME_RE,
  isSameActorReference
} from "../../../automation/apps/minions/links.mjs";
import {
  isBeastMinion,
  applyExoditeBeastSuppression,
  restoreExoditeBeastSuppression
} from "../../../automation/apps/minions/rules.mjs";
import { syncPackInitiativeInCombat } from "../../../automation/apps/minions/initiative.mjs";
import { canEditActor, findCombatantForActor } from "../../../automation/core/actor-access.mjs";
import { actorItems } from "../../../automation/core/utils.mjs";

const ACTOR_TYPE_LABELS = Object.freeze({
  character: "Персонаж",
  daemon: "Демон",
  demonPrince: "Демон-Принц",
  horde: "Орда",
  vehicle: "Техника",
  ship: "Корабль"
});

function detectDefaultRole(doc) {
  const isMastiff = MASTIFF_NAME_RE.test(String(doc?.name || ""));
  const isBeast = !isMastiff && isBeastMinion(null, doc);
  return {
    role: isMastiff ? "mastiff" : (isBeast ? "beast" : "minion"),
    isMastiff,
    isBeast
  };
}

function findSceneToken(doc, uuid) {
  if (doc?.token?.object) return doc.token.object;
  const active = doc?.getActiveTokens?.();
  if (Array.isArray(active) && active.length) return active[0];
  const placeables = globalThis.canvas?.tokens?.placeables || [];
  for (const tok of placeables) {
    if (!tok) continue;
    if (uuid && (tok.actor?.uuid === uuid || tok.document?.uuid === uuid)) return tok;
    if (doc?.id && !doc.isToken && tok.document?.actorLink !== false && tok.actor?.id === doc.id) return tok;
  }
  return null;
}

function hasCombatant(combat, doc, uuid) {
  if (!combat?.combatants) return false;
  for (const c of combat.combatants) {
    if (uuid && (c.actor?.uuid === uuid || c.token?.uuid === uuid)) return true;
    if (doc?.uuid && (c.actor?.uuid === doc.uuid || c.token?.uuid === doc.uuid)) return true;
    if (doc?.token?.uuid && c.token?.uuid === doc.token.uuid) return true;
    if (doc?.id && !doc.isToken && !String(uuid || "").includes(".Token.") && c.token?.actorLink !== false) {
      if (c.actorId === doc.id || c.actor?.id === doc.id) return true;
    }
  }
  return false;
}

async function resolveDroppedActor(data) {
  if (!data || typeof data !== "object") return null;
  if (data.type === "Actor" && typeof globalThis.Actor?.fromDropData === "function") {
    try {
      const a = await globalThis.Actor.fromDropData(data);
      if (a) return a;
    } catch { /* fallback below */ }
  }
  if (data.uuid && typeof globalThis.fromUuid === "function") {
    try {
      const doc = await globalThis.fromUuid(data.uuid);
      return doc?.actor ?? doc ?? null;
    } catch { /* ignore */ }
  }
  return null;
}

/** Привязать перетащенного Актёра/Токена к свите персонажа. */
export async function handleSheetActorDrop(sheet, event, data) {
  const owner = sheet?.actor;
  if (!owner || !sheet?.isEditable || owner.type !== "character") return false;
  const target = event?.target instanceof Element ? event.target : null;
  const onMinionZone = Boolean(
    target?.closest?.("[data-minion-drop], .mnx-wrap, .cbx-subtab[data-csub='minions']")
    || (sheet._legacyTabs?.primary === "combat" && sheet._combatSub === "minions")
  );
  const dropped = await resolveDroppedActor(data);
  if (!dropped || dropped.documentName !== "Actor") return false;
  if (isSameActorReference(owner, dropped.uuid || dropped.id)) {
    globalThis.ui?.notifications?.warn?.("Нельзя привязать персонажа в качестве собственного миньона.");
    return false;
  }

  if (!onMinionZone) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: "Добавить в Свиту?", icon: "fa-solid fa-paw" },
      classes: ["warhammer-dbc", "wh-cog", "wh-holo"],
      content: `<p>Привязать <b>${esc(dropped.name)}</b> в Свиту персонажа <b>${esc(owner.name)}</b>?</p>`
    });
    if (!ok) return false;
  }

  const meta = detectDefaultRole(dropped);
  const res = await linkMinion(owner, {
    uuid: dropped.uuid || `Actor.${dropped.id}`,
    alias: dropped.name || "",
    role: meta.role,
    initiativeSync: true,
    isMastiff: meta.isMastiff,
    isBeast: meta.isBeast,
    doc: dropped
  });
  if (res.ok) {
    globalThis.ui?.notifications?.info?.(`«${dropped.name}» добавлен в Свиту (${ROLE_LABELS[meta.role] || "Миньон"}).`);
  } else if (res.reason === "duplicate") {
    globalThis.ui?.notifications?.warn?.(`«${dropped.name}» уже в списке Свиты.`);
  }
  return res.ok;
}

async function openActorPickerDialog(owner) {
  if (!canEditActor(owner)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения Свиты «${owner.name}».`);
    return;
  }
  const existing = getLinkedMinions(owner);
  const linkedUuids = new Set(existing.map(m => m.uuid));
  const allActors = [...(globalThis.game?.actors ?? [])]
    .filter(a => a && a.type !== "ship" && !isSameActorReference(owner, a.uuid || a.id) && !linkedUuids.has(a.uuid) && !linkedUuids.has(`Actor.${a.id}`))
    .filter(a => a.visible !== false && (globalThis.game?.user?.isGM || a.testUserPermission?.(globalThis.game.user, "OBSERVER")))
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));

  if (!allActors.length) {
    globalThis.ui?.notifications?.warn?.("Нет доступных Актёров для привязки. Создайте Актёра-миньона или выделите его токен на сцене.");
    return;
  }

  const roleOpts = Object.entries(ROLE_LABELS)
    .map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`)
    .join("");
  const rowsHtml = allActors.map(a => {
    const defRole = detectDefaultRole(a).role;
    const typeLbl = ACTOR_TYPE_LABELS[a.type] || a.type;
    const search = `${a.name || ""} ${typeLbl}`.toLowerCase();
    return `<label class="mnx-pick-row" data-search="${esc(search)}">
      <input type="checkbox" name="pickUuid" value="${esc(a.uuid)}" data-def-role="${esc(defRole)}"/>
      <img src="${esc(a.img || "icons/svg/mystery-man.svg")}" alt=""/>
      <span class="mnx-pick-info"><b>${esc(a.name)}</b><small>${esc(typeLbl)} · авто-роль: ${esc(ROLE_LABELS[defRole] || "Миньон")}</small></span>
    </label>`;
  }).join("");

  const content = `<div class="mnx-picker">
    <div class="mnx-pick-top">
      <input type="search" class="mnx-pick-q" placeholder="Поиск Актёра по имени…" autocomplete="off" autofocus/>
      <label class="mnx-pick-role"><span>Роль</span>
        <select name="overrideRole">
          <option value="auto" selected>Автоопределение</option>
          ${roleOpts}
        </select>
      </label>
    </div>
    <div class="mnx-pick-list">${rowsHtml}</div>
    <div class="mnx-pick-hint">Отметьте одного или нескольких Актёров. Для нескольких копий одного NPC лучше выделить их токены на сцене и нажать «Выделенный токен».</div>
  </div>`;

  await foundry.applications.api.DialogV2.wait({
    window: { title: `Добавить в Свиту — ${owner.name}`, icon: "fa-solid fa-paw" },
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "mnx-pick-dialog"],
    position: { width: 460 },
    content,
    render: (_ev, dlg) => {
      const root = dlg.element;
      const q = root.querySelector(".mnx-pick-q");
      const rows = [...root.querySelectorAll(".mnx-pick-row")];
      q?.addEventListener("input", () => {
        const needle = q.value.trim().toLowerCase();
        for (const r of rows) {
          r.style.display = (!needle || (r.dataset.search || "").includes(needle)) ? "" : "none";
        }
      });
    },
    buttons: [
      {
        action: "add",
        label: "Привязать выбранных",
        icon: "fa-solid fa-plus",
        default: true,
        callback: async (_ev, _btn, dlg) => {
          const root = dlg.element;
          const roleMode = root.querySelector("select[name='overrideRole']")?.value || "auto";
          const checked = [...root.querySelectorAll("input[name='pickUuid']:checked")];
          if (!checked.length) {
            globalThis.ui?.notifications?.warn?.("Отметьте хотя бы одного Актёра.");
            return;
          }
          let added = 0;
          for (const cb of checked) {
            const uuid = cb.value;
            const doc = await resolveMinionActor(uuid);
            if (!doc) continue;
            const role = roleMode === "auto" ? (cb.dataset.defRole || detectDefaultRole(doc).role) : roleMode;
            const r = await linkMinion(owner, {
              uuid: doc.uuid || uuid,
              alias: doc.name || "",
              role,
              initiativeSync: true,
              isMastiff: role === "mastiff",
              isBeast: role === "beast",
              doc
            });
            if (r.ok) added += 1;
          }
          if (added > 0) globalThis.ui?.notifications?.info?.(`Добавлено в Свиту: ${added}.`);
        }
      },
      { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", type: "button" }
    ],
    rejectClose: false
  });
}

async function handleLinkSelected(owner) {
  if (!canEditActor(owner)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения Свиты «${owner.name}».`);
    return;
  }
  const controlled = globalThis.canvas?.tokens?.controlled || [];
  const targets = controlled.filter(t => t?.actor && !isSameActorReference(owner, t.actor.uuid || t.actor.id));
  if (!targets.length) {
    globalThis.ui?.notifications?.warn?.("Выделите на сцене хотя бы один токен миньона (кроме самого хозяина).");
    return;
  }
  let added = 0;
  for (const tok of targets) {
    const a = tok.actor;
    const meta = detectDefaultRole(a);
    const res = await linkMinion(owner, {
      uuid: a.uuid || `Actor.${a.id}`,
      alias: a.name || "",
      role: meta.role,
      initiativeSync: true,
      isMastiff: meta.isMastiff,
      isBeast: meta.isBeast,
      doc: a
    });
    if (res.ok) added += 1;
    else if (res.reason === "no-permission") break;
  }
  if (added > 0) globalThis.ui?.notifications?.info?.(`Привязано токенов в Свиту: ${added}.`);
  else globalThis.ui?.notifications?.warn?.("Выделенные токены уже привязаны к Свите.");
}

async function handleJoinAndSyncCombat(owner) {
  const combat = globalThis.game?.combat;
  if (!combat) {
    globalThis.ui?.notifications?.warn?.("Нет активного боя. Сначала добавьте хозяина в Combat Tracker.");
    return;
  }
  const sceneId = globalThis.canvas?.scene?.id;
  const toCreate = [];

  if (sceneId && !findCombatantForActor(owner, combat)) {
    const ownerTok = findSceneToken(owner, owner.uuid);
    if (ownerTok) {
      toCreate.push({
        tokenId: ownerTok.id,
        sceneId,
        actorId: owner.id,
        hidden: Boolean(ownerTok.document?.hidden)
      });
    }
  }

  const links = getLinkedMinions(owner);
  const resolvedPairs = await Promise.all(links.map(async link => ({ link, doc: await resolveMinionActor(link.uuid) })));
  for (const { link, doc } of resolvedPairs) {
    if (!doc || hasCombatant(combat, doc, link.uuid)) continue;
    const tok = findSceneToken(doc, link.uuid);
    if (!tok || !sceneId) continue;
    toCreate.push({
      tokenId: tok.id,
      sceneId,
      actorId: doc.id,
      hidden: Boolean(tok.document?.hidden)
    });
  }

  if (toCreate.length && typeof combat.createEmbeddedDocuments === "function") {
    try {
      await combat.createEmbeddedDocuments("Combatant", toCreate);
    } catch (err) {
      console.warn("warhammer-dbc | Не удалось добавить токены свиты в бой:", err);
    }
  }

  const ownerCb = findCombatantForActor(owner, combat);
  if (!ownerCb || ownerCb.initiative == null || ownerCb.initiative === "") {
    if (toCreate.length) {
      globalThis.ui?.notifications?.info?.(`В бой добавлено участников: ${toCreate.length}. Бросьте инициативу «${owner.name}» и нажмите «В бой / Иниц.» ещё раз для выравнивания стаи.`);
    } else {
      globalThis.ui?.notifications?.warn?.(`У «${owner.name}» ещё не брошена инициатива в текущем бою.`);
    }
    return;
  }

  await syncPackInitiativeInCombat(owner, combat);
}

async function handleQuickRoll(uuid) {
  const doc = await resolveMinionActor(uuid);
  if (!doc) return;
  if (!canEditActor(doc)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для броска от имени «${doc.name || "миньона"}».`);
    return;
  }
  const items = actorItems(doc);
  const weapon = items.find(i => i.type === "weapon" && i.system?.equipped) || items.find(i => i.type === "weapon");
  if (weapon && typeof doc.sheet?._showAttackDialog === "function") return doc.sheet._showAttackDialog(weapon);
  const perFallback = (Number(doc.system?.characteristics?.per?.total ?? doc.system?.characteristics?.ws?.total ?? 30) || 30) - 20;
  const awTotal = Number(doc.system?.skills?.awareness?.total ?? perFallback);
  if (typeof doc.sheet?._rollSkill === "function") return doc.sheet._rollSkill("Бдительность", awTotal, "per");
  doc.sheet?.render?.(true);
}

async function handleFocusToken(uuid, shiftKey) {
  const doc = await resolveMinionActor(uuid);
  const tok = findSceneToken(doc, uuid);
  if (!tok) {
    globalThis.ui?.notifications?.warn?.("Токен этого миньона не найден на текущей сцене.");
    return;
  }
  if (shiftKey) {
    tok.setTarget?.(!tok.isTargeted, { releaseOthers: false });
  } else {
    tok.control?.({ releaseOthers: true });
    globalThis.canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 250 });
  }
}

/** Немутирующие слушатели Свиты (доступны наблюдателям). */
export function bindMinionsUI(html) {
  const rootEl = html?.[0] ?? html;
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;

  rootEl.querySelectorAll(".mnx-open-window").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      import("../../../automation/apps/minions/view.mjs")
        .then(m => m.openMinionManager(this.actor))
        .catch(err => console.error("warhammer-dbc | openMinionManager:", err));
    });
  });

  rootEl.querySelectorAll(".mnx-open-sheet").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      (await resolveMinionActor(btn.dataset.minionUuid))?.sheet?.render?.(true);
    });
  });

  rootEl.querySelectorAll(".mnx-focus-token").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      await handleFocusToken(btn.dataset.minionUuid, ev.shiftKey);
    });
  });
}

/** Мутирующие слушатели Свиты (после проверки isEditable). */
export function bindMinions(html) {
  const rootEl = html?.[0] ?? html;
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;
  const owner = this.actor;

  // Визуальная подсветка зоны перетаскивания
  rootEl.querySelectorAll("[data-minion-drop]").forEach(zone => {
    if (zone.dataset.whDropBound) return;
    zone.dataset.whDropBound = "1";
    zone.addEventListener("dragover", ev => {
      ev.preventDefault();
      zone.classList.add("is-dragover");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("is-dragover"));
    zone.addEventListener("drop", () => zone.classList.remove("is-dragover"));
  });

  rootEl.querySelectorAll(".mnx-pick-actor").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      void openActorPickerDialog(owner);
    });
  });

  rootEl.querySelectorAll(".mnx-link-selected").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      void handleLinkSelected(owner);
    });
  });

  rootEl.querySelectorAll(".mnx-sync-combat").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      void handleJoinAndSyncCombat(owner);
    });
  });

  rootEl.querySelectorAll(".mnx-role-sel").forEach(sel => {
    if (sel.dataset.whBound) return;
    sel.dataset.whBound = "1";
    sel.addEventListener("change", async ev => {
      ev.stopPropagation();
      await setMinionRole(owner, sel.dataset.minionUuid, sel.value);
    });
  });

  rootEl.querySelectorAll(".mnx-sync-cb").forEach(cb => {
    if (cb.dataset.whBound) return;
    cb.dataset.whBound = "1";
    cb.addEventListener("change", async ev => {
      ev.stopPropagation();
      await setMinionInitiativeSync(owner, cb.dataset.minionUuid, cb.checked);
    });
  });

  rootEl.querySelectorAll(".mnx-quick-roll").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      void handleQuickRoll(btn.dataset.minionUuid);
    });
  });

  rootEl.querySelectorAll(".mnx-exodite-suppress").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const doc = await resolveMinionActor(btn.dataset.minionUuid);
      if (!doc) return;
      const r = await applyExoditeBeastSuppression(owner, doc);
      if (r.ok && r.removed.length) {
        globalThis.ui?.notifications?.info?.(`Экзодит снял черты у «${doc.name}»: ${r.removed.join(", ")}.`);
        this.render();
      }
    });
  });

  rootEl.querySelectorAll(".mnx-exodite-restore").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const doc = await resolveMinionActor(btn.dataset.minionUuid);
      if (!doc) return;
      const r = await restoreExoditeBeastSuppression(doc);
      if (r.ok && r.restored.length) {
        globalThis.ui?.notifications?.info?.(`Восстановлены черты «${doc.name}»: ${r.restored.join(", ")}.`);
        this.render();
      }
    });
  });

  rootEl.querySelectorAll(".mnx-unlink").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      await unlinkMinion(owner, btn.dataset.minionUuid);
    });
  });
}
