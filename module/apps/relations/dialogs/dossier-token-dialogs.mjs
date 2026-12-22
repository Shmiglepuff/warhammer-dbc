// module/apps/relations/dialogs/dossier-token-dialogs.mjs
// Безопасное досье знакомого НПС и диалог размещения токенов / копий на Паутине Связей.

import {
  linkKindMeta,
  npcStatusMeta,
  formatTrustSigned,
  formatAffinitySigned
} from "../../../constants/relations.mjs";
import { esc } from "../../../helpers/html.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import {
  loadRelationsRegistry,
  resolveNodeProfile,
  resolveActorPortrait,
  getActorRelations,
  createNodeAliases,
  restoreNodesToBoard,
  saveRelationsLayout
} from "../store.mjs";
import { partyCharacters, allNpcActors, wireSearchFilter } from "./shared.mjs";

/**
 * Безопасная карточка досье знакомого НПС (для игроков без доступа к листу/статам актёра).
 */
export function openNpcDossierDialog(actorId, { onOpenGraph = null } = {}) {
  const user = globalThis.game?.user;
  if (!actorId || !user) return;
  const reg = loadRelationsRegistry();
  const prof = resolveNodeProfile(actorId, reg, user);
  const st = npcStatusMeta(prof.status);
  const rels = getActorRelations(actorId, user, reg);

  const relRows = rels.length
    ? rels.map(({ link, otherId }) => {
      const op = resolveNodeProfile(otherId, reg, user);
      const km = linkKindMeta(link);
      const valText = link.bondScope === "personal" ? formatAffinitySigned(link.affinity) : formatTrustSigned(link.trust);
      return `
        <div class="reldos-rel">
          <img src="${esc(op.img)}" alt=""/>
          <div class="reldos-rel-tx">
            <b>${esc(op.name)}</b>
            <small style="color:${km.color}">${esc(km.label)}${link.label ? ` · ${esc(link.label)}` : ""}</small>
          </div>
          <span class="reldos-trust">${valText}</span>
        </div>`;
    }).join("")
    : `<div class="reldos-empty">Нет известных связей</div>`;

  const content = `
    <div class="wh-reldos">
      <div class="reldos-hero">
        <img class="reldos-img ${prof.status === "dead" ? "is-dead" : ""}" src="${esc(prof.img)}" alt=""/>
        <div class="reldos-meta">
          <h3>${esc(prof.name)}</h3>
          ${prof.role ? `<div class="reldos-role">${esc(prof.role)}</div>` : ""}
          ${prof.faction ? `<div class="reldos-fac"><i class="fa-solid fa-shield-halved"></i> ${esc(prof.faction)}</div>` : ""}
          <span class="reldos-status" style="--stc:${st.color}"><i class="fa-solid ${st.icon}"></i> ${esc(st.label)}</span>
        </div>
      </div>
      ${prof.publicNote ? `<div class="reldos-note"><span class="reld-lbl">Известные сведения</span><p>${esc(prof.publicNote)}</p></div>` : ""}
      <div class="reldos-rels">
        <span class="reld-lbl">Известные связи (${rels.length})</span>
        ${relRows}
      </div>
    </div>`;

  const buttons = {
    ...(typeof onOpenGraph === "function" ? {
      graph: {
        icon: `<i class="fa-solid fa-diagram-project"></i>`,
        label: "На графе связей",
        callback: () => onOpenGraph(actorId)
      }
    } : {}),
    close: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Закрыть" }
  };

  new WhDialog({
    title: `Досье — ${prof.name}`,
    content,
    buttons,
    default: "close"
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog", "wh-reldos-dialog"], width: 460 }).render(true);
}

/**
 * Диалог ГМа: разместить на «Паутине Связей» новые токен-копии существующих персонажей
 * (для создания нескольких групп на одном полотне) или вернуть ранее убранных персонажей.
 */
export function openPlaceTokenDialog({ centerWorld = { x: 0, y: 0 }, onBoardIds = new Set(), onPlaced = null } = {}) {
  if (!globalThis.game?.user?.isGM) return;
  const reg = loadRelationsRegistry();
  const removedSet = new Set(reg.removedNodes || []);
  const boardSet = onBoardIds instanceof Set ? onBoardIds : new Set(onBoardIds || []);
  const pcs = partyCharacters();
  const npcs = allNpcActors();
  const allActors = [
    ...pcs.map(a => ({ actor: a, isParty: true })),
    ...npcs.map(a => ({ actor: a, isParty: false })),
    ...Object.values(reg.factions).filter(f => removedSet.has(f.id)).map(f => ({ actor: f, isParty: false }))
  ];
  if (!allActors.length) {
    ui.notifications?.info("В мире пока нет персонажей или НПС.");
    return;
  }

  const removedCount = allActors.filter(x => removedSet.has(x.actor.id)).length;
  const rowsHtml = allActors.map(({ actor, isParty }) => {
    const isRemoved = removedSet.has(actor.id);
    const isOnBoard = boardSet.has(actor.id) && !isRemoved;
    const kn = reg.knownNpcs?.[actor.id];
    const sub = reg.factions[actor.id] ? "Фракция" : [kn?.role || actor.system?.archetype || "", kn?.faction || actor.system?.lineageOrigin || ""].filter(Boolean).join(" · ");
    const statusBadge = isRemoved
      ? `<span class="reld-tag is-removed">Убран</span>`
      : (isOnBoard
        ? `<span class="reld-tag is-known">На схеме → копия</span>`
        : (isParty ? `<span class="reld-tag is-party">Партия</span>` : `<span class="reld-tag is-hidden">НПС</span>`));
    const grp = isRemoved ? "removed" : (isParty ? "party" : "npc");
    return `
      <label class="reld-target reld-tok-row" data-aid="${esc(actor.id)}" data-grp="${grp}" data-removed="${isRemoved ? "1" : "0"}" data-onboard="${isOnBoard ? "1" : "0"}" data-search="${esc(`${actor.name} ${sub}`.toLowerCase())}">
        <input type="checkbox" name="pickActor" value="${esc(actor.id)}" class="reld-tok-chk"/>
        <img src="${esc(resolveActorPortrait(actor, kn?.img || ""))}" alt=""/>
        <span class="reld-tinfo"><b>${esc(actor.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>
        <span class="reld-tmeta">${statusBadge}</span>
      </label>`;
  }).join("");

  const content = `
    <div class="wh-reld wh-tok-dlg">
      <div class="reld-pick-head">
        <span class="reld-lbl">Выберите одного или нескольких персонажей</span>
        <input type="search" class="reld-search" placeholder="Поиск по имени…"/>
      </div>
      <div class="reld-filter-row">
        <button type="button" class="reld-flt cg-raw is-on" data-flt="all">Все (${allActors.length})</button>
        <button type="button" class="reld-flt cg-raw" data-flt="party">Партия (${pcs.length})</button>
        <button type="button" class="reld-flt cg-raw" data-flt="npc">НПС (${npcs.length})</button>
        ${removedCount ? `<button type="button" class="reld-flt cg-raw" data-flt="removed">Убранные (${removedCount})</button>` : ""}
      </div>
      <div class="reld-targets reld-tok-list">${rowsHtml}</div>
      <label class="reld-fld">
        <span class="reld-lbl">Подпись группы для копий (необязательно)</span>
        <input type="text" name="groupTag" maxlength="60" placeholder="Напр.: Внутри свиты, Личный круг, Союзники…"/>
      </label>
      <label class="reld-chk">
        <input type="checkbox" name="forceAlias"/>
        <span>Всегда создавать новую токен-копию (даже если персонаж убран или ещё не на схеме)</span>
      </label>
    </div>`;

  new WhDialog({
    title: "Разместить токены / копии на Паутине Связей",
    content,
    buttons: {
      place: {
        icon: `<i class="fa-solid fa-clone"></i>`,
        label: "Поставить на схему",
        callback: async (html) => {
          const root = html?.[0] || html;
          const checked = [...(root?.querySelectorAll?.("input[name=pickActor]:checked") || [])].map(i => i.value);
          if (!checked.length) {
            ui.notifications?.warn("Отметьте хотя бы одного персонажа.");
            return;
          }
          const tag = String(root?.querySelector?.("input[name=groupTag]")?.value || "").trim();
          const forceAlias = Boolean(root?.querySelector?.("input[name=forceAlias]")?.checked);
          const cx = Number(centerWorld?.x) || 0;
          const cy = Number(centerWorld?.y) || 0;
          const cols = Math.max(1, Math.ceil(Math.sqrt(checked.length)));
          const gapX = 165;
          const gapY = 145;
          const aliasItems = [];
          const restoreIds = [];
          const restorePos = {};
          const pinPos = {};

          checked.forEach((aid, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const wx = Math.round(cx + (col - (Math.min(checked.length, cols) - 1) / 2) * gapX);
            const wy = Math.round(cy + (row - (Math.ceil(checked.length / cols) - 1) / 2) * gapY);
            const isRem = removedSet.has(aid);
            const isOnB = boardSet.has(aid) && !isRem;
            if ((forceAlias || isOnB) && !reg.factions[aid]) {
              aliasItems.push({ actorId: aid, tag, x: wx, y: wy });
            } else if (isRem) {
              restoreIds.push(aid);
              restorePos[aid] = { x: wx, y: wy };
            } else {
              pinPos[aid] = { x: wx, y: wy, pinned: true };
            }
          });

          if (restoreIds.length) await restoreNodesToBoard(restoreIds, restorePos);
          if (Object.keys(pinPos).length) await saveRelationsLayout(pinPos);
          if (aliasItems.length) await createNodeAliases(aliasItems);

          const parts = [];
          if (aliasItems.length) parts.push(`копий: ${aliasItems.length}`);
          if (restoreIds.length) parts.push(`возвращено: ${restoreIds.length}`);
          if (Object.keys(pinPos).length) parts.push(`добавлено: ${Object.keys(pinPos).length}`);
          ui.notifications?.info(`На схему помещено (${parts.join(", ")}).`);
          if (typeof onPlaced === "function") onPlaced();
        }
      },
      cancel: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Отмена" }
    },
    default: "place",
    render: (html) => {
      const root = html?.[0] || html;
      if (!root) return;
      const { rows } = wireSearchFilter(root, { rowSelector: ".reld-tok-row", groupKey: "grp" });
      rows.forEach(r => {
        const chk = r.querySelector("input[type=checkbox]");
        chk?.addEventListener("change", () => r.classList.toggle("is-selected", chk.checked));
      });
    }
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 620 }).render(true);
}
