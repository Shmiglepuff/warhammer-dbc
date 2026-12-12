// module/apps/relations/dialogs.mjs
// Диалоги системы связей (DialogV2 / WhDialog):
//   1. openRelationLinkDialog — создание / редактирование связи между персонажами и знакомыми НПС.
//   2. openKnownNpcsManager   — пульт ГМа «Знакомые НПС» (открытие доступа игрокам без показа статблока).
//   3. openNpcDossierDialog   — безопасное досье знакомого НПС для игрока (портрет, роль, фракция, заметка).

import {
  RELATION_KINDS,
  NPC_STATUSES,
  TRUST_SCALE,
  relationKindMeta,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned
} from "../../constants/relations.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import {
  loadRelationsRegistry,
  getLinkableTargetsFor,
  resolveNodeProfile,
  resolveActorPortrait,
  getActorRelations,
  upsertRelationLink,
  deleteRelationLink,
  setKnownNpc
} from "./store.mjs";

function _partyCharacters() {
  const g = globalThis.game;
  return (g?.actors?.contents ?? g?.actors ?? [])
    .filter(a => a && a.type === "character" && a.hasPlayerOwner)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

function _allNpcActors() {
  const g = globalThis.game;
  return (g?.actors?.contents ?? g?.actors ?? [])
    .filter(a => a && ["character", "daemon", "demonPrince"].includes(a.type) && !a.hasPlayerOwner)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

/**
 * Диалог создания или редактирования связи между `fromActorId` и выбранным персонажем / знакомым НПС.
 */
export function openRelationLinkDialog({ fromActorId, toActorId = "", link = null } = {}) {
  const user = globalThis.game?.user;
  if (!user || !fromActorId) return;
  const isGM = Boolean(user.isGM);
  const reg = loadRelationsRegistry();
  const fromProf = resolveNodeProfile(fromActorId, reg, user);
  const isEdit = Boolean(link?.id);
  const targets = getLinkableTargetsFor(fromActorId, reg, user);

  // Если редактируем существующую связь — гарантируем, что целевой узел есть в списке
  const initToId = isEdit ? (link.fromId === fromActorId ? link.toId : link.fromId) : (toActorId || "");
  if (initToId && !targets.some(t => t.id === initToId)) {
    const p = resolveNodeProfile(initToId, reg, user);
    targets.unshift({
      id: p.id, name: p.name, img: p.img, role: p.role, faction: p.faction,
      status: p.status, isParty: p.isParty, knownScope: p.knownScope, isKnown: true
    });
  }

  if (!isEdit && !targets.length) {
    ui.notifications?.info(
      isGM
        ? "В мире пока нет других персонажей или НПС для создания связи."
        : "Пока нет знакомых НПС или сопартийцев. Попросите мастера отметить знакомых вашему персонажу НПС."
    );
    return;
  }

  const initKind = link?.kind || "contact";
  const initTrust = Number.isFinite(Number(link?.trust)) ? Number(link.trust) : 0;
  const initLabel = link?.label || "";
  const initNote = link?.note || "";
  const initGmNote = isGM ? (link?.gmNote || "") : "";
  const initMutual = link ? Boolean(link.mutual) : true;
  const initHidden = isGM ? Boolean(link?.gmHidden) : false;

  const targetListHtml = targets.map(t => {
    const st = npcStatusMeta(t.status);
    const sel = t.id === initToId ? "is-selected" : "";
    const tag = t.isParty
      ? `<span class="reld-tag is-party">Партия</span>`
      : (t.isKnown ? `<span class="reld-tag is-known">Знаком</span>` : `<span class="reld-tag is-hidden">Скрыт</span>`);
    const sub = [t.role, t.faction].filter(Boolean).join(" · ");
    return `
      <button type="button" class="reld-target cg-raw ${sel}"
        data-tid="${esc(t.id)}"
        data-search="${esc(`${t.name} ${t.role} ${t.faction}`.toLowerCase())}"
        data-group="${t.isParty ? "party" : (t.isKnown ? "known" : "hidden")}"
        data-is-npc="${t.isParty ? "0" : "1"}"
        data-is-known="${t.isKnown ? "1" : "0"}">
        <img src="${esc(t.img)}" alt=""/>
        <span class="reld-tinfo">
          <b>${esc(t.name)}</b>
          ${sub ? `<small>${esc(sub)}</small>` : ""}
        </span>
        <span class="reld-tmeta">
          ${tag}
          ${t.status !== "alive" ? `<span class="reld-st" style="--stc:${st.color}" data-tooltip="${esc(st.label)}"><i class="fa-solid ${st.icon}"></i></span>` : ""}
        </span>
      </button>`;
  }).join("");

  const kindsHtml = RELATION_KINDS.map(k => `
    <button type="button" class="reld-kind cg-raw ${k.key === initKind ? "is-on" : ""}"
      data-kind="${k.key}" style="--rk:${k.color}" data-tooltip="${esc(k.desc)}">
      <i class="fa-solid ${k.icon}"></i><span>${esc(k.label)}</span>
    </button>
  `).join("");

  const trustHtml = TRUST_SCALE.map(t => `
    <button type="button" class="reld-trust-pip cg-raw ${t.val === initTrust ? "is-on" : ""} ${t.val < 0 ? "is-neg" : (t.val > 0 ? "is-pos" : "is-zero")}"
      data-trust="${t.val}" data-tooltip="${esc(t.label)} (${formatTrustSigned(t.val)})">${formatTrustSigned(t.val)}</button>
  `).join("");

  const content = `
    <div class="wh-reld">
      <div class="reld-from">
        <img src="${esc(fromProf.img)}" alt=""/>
        <div>
          <small>${isEdit ? "Редактирование связи" : "Новая связь персонажа"}</small>
          <b>${esc(fromProf.name)}</b>
        </div>
      </div>

      ${isEdit ? `<input type="hidden" name="toId" value="${esc(initToId)}"/>
        <div class="reld-fixed-to">
          <span class="reld-lbl">Связанный персонаж</span>
          <div class="reld-fixed-card">
            <img src="${esc(resolveNodeProfile(initToId, reg, user).img)}" alt=""/>
            <b>${esc(resolveNodeProfile(initToId, reg, user).name)}</b>
          </div>
        </div>`
      : `<div class="reld-pick-wrap">
          <div class="reld-pick-head">
            <span class="reld-lbl">${isGM ? "Выберите персонажа или НПС" : "Знакомые НПС и сопартийцы"}</span>
            <input type="search" class="reld-search" placeholder="Поиск по имени или фракции…"/>
          </div>
          ${isGM ? `<div class="reld-filter-row">
            <button type="button" class="reld-flt cg-raw is-on" data-flt="all">Все (${targets.length})</button>
            <button type="button" class="reld-flt cg-raw" data-flt="known">Знакомые</button>
            <button type="button" class="reld-flt cg-raw" data-flt="party">Партия</button>
            <button type="button" class="reld-flt cg-raw" data-flt="hidden">Скрытые НПС</button>
          </div>` : ""}
          <div class="reld-targets">${targetListHtml}</div>
          <input type="hidden" name="toId" value="${esc(initToId)}"/>
        </div>`}

      <div class="reld-section">
        <span class="reld-lbl">Тип связи</span>
        <div class="reld-kinds">${kindsHtml}</div>
        <input type="hidden" name="kind" value="${esc(initKind)}"/>
      </div>

      <div class="reld-section">
        <div class="reld-trust-head">
          <span class="reld-lbl">Отношение / Доверие</span>
          <em class="reld-trust-cur">${esc(trustLabel(initTrust))} (${formatTrustSigned(initTrust)})</em>
        </div>
        <div class="reld-trust-row">${trustHtml}</div>
        <input type="hidden" name="trust" value="${initTrust}"/>
      </div>

      <label class="reld-fld">
        <span class="reld-lbl">Краткая подпись связи (отображается на графе)</span>
        <input type="text" name="label" value="${esc(initLabel)}" maxlength="140" placeholder="Напр.: Информатор в шпиле, Спас из засады, Долг крови…"/>
      </label>

      <label class="reld-fld">
        <span class="reld-lbl">Заметки</span>
        <textarea name="note" rows="3" maxlength="1200" placeholder="Подробности знакомства, договорённости, услуги…">${esc(initNote)}</textarea>
      </label>

      <div class="reld-checks">
        <label class="reld-chk"><input type="checkbox" name="mutual" ${initMutual ? "checked" : ""}/><span>Двусторонняя связь (отображается в листах обеих сторон)</span></label>
        ${isGM ? `
          <label class="reld-chk reld-reveal-wrap" style="display:none"><input type="checkbox" name="revealNpc" checked/><span>Открыть этого НПС как знакомого для <b>${esc(fromProf.name)}</b></span></label>
          <label class="reld-chk is-gm"><input type="checkbox" name="gmHidden" ${initHidden ? "checked" : ""}/><span>Скрытая интрига (видит только ГМ — скрыта от игроков)</span></label>
        ` : ""}
      </div>

      ${isGM ? `
      <label class="reld-fld is-gm">
        <span class="reld-lbl"><i class="fa-solid fa-eye-slash"></i> Секретная заметка ГМа (игрокам не видна)</span>
        <textarea name="gmNote" rows="2" maxlength="1200" placeholder="Истинные мотивы, тайная верность, цена предательства…">${esc(initGmNote)}</textarea>
      </label>` : ""}
    </div>`;

  const buttons = {
    save: {
      icon: `<i class="fa-solid fa-check"></i>`,
      label: isEdit ? "Сохранить" : "Добавить связь",
      callback: async (html) => {
        const root = html?.[0] || html;
        const q = (s) => root?.querySelector?.(s);
        const targetId = String(q("input[name=toId]")?.value || "").trim();
        if (!targetId) {
          ui.notifications?.warn("Выберите персонажа или НПС из списка.");
          return;
        }
        const payload = {
          ...(isEdit ? { id: link.id } : {}),
          fromId: isEdit ? link.fromId : fromActorId,
          toId: isEdit ? link.toId : targetId,
          kind: q("input[name=kind]")?.value || "contact",
          trust: Number(q("input[name=trust]")?.value) || 0,
          label: q("input[name=label]")?.value || "",
          note: q("textarea[name=note]")?.value || "",
          mutual: Boolean(q("input[name=mutual]")?.checked),
          ...(isGM ? {
            gmNote: q("textarea[name=gmNote]")?.value || "",
            gmHidden: Boolean(q("input[name=gmHidden]")?.checked)
          } : {})
        };
        const revealChk = isGM && q("input[name=revealNpc]");
        const revealWrap = isGM && q(".reld-reveal-wrap");
        const revealNpcTo = (revealChk && revealWrap && revealWrap.style.display !== "none" && revealChk.checked && !payload.gmHidden)
          ? { actorId: targetId, forActorId: fromActorId, mode: "selected" }
          : null;
        const ok = await upsertRelationLink(payload, { revealNpcTo });
        if (!ok) ui.notifications?.warn("Не удалось сохранить связь (проверьте права доступа или наличие ГМа в сети).");
      }
    },
    ...(isEdit ? {
      remove: {
        icon: `<i class="fa-solid fa-trash"></i>`,
        label: "Удалить",
        callback: async () => {
          await deleteRelationLink(link.id);
        }
      }
    } : {}),
    cancel: {
      icon: `<i class="fa-solid fa-xmark"></i>`,
      label: "Отмена"
    }
  };

  new WhDialog({
    title: isEdit ? `Связь — ${fromProf.name}` : `Добавить связь — ${fromProf.name}`,
    content,
    buttons,
    default: "save",
    render: (html) => {
      const root = html?.[0] || html;
      if (!root) return;
      const toInput = root.querySelector("input[name=toId]");
      const kindInput = root.querySelector("input[name=kind]");
      const trustInput = root.querySelector("input[name=trust]");
      const trustLbl = root.querySelector(".reld-trust-cur");
      const revealWrap = root.querySelector(".reld-reveal-wrap");

      const updateRevealVis = (btn) => {
        if (!revealWrap) return;
        const isNpc = btn?.dataset?.isNpc === "1";
        const isKnown = btn?.dataset?.isKnown === "1";
        revealWrap.style.display = (isNpc && !isKnown) ? "" : "none";
      };

      const targetBtns = [...root.querySelectorAll(".reld-target")];
      const initSelBtn = targetBtns.find(b => b.classList.contains("is-selected"));
      if (initSelBtn) updateRevealVis(initSelBtn);

      targetBtns.forEach(btn => {
        btn.addEventListener("click", () => {
          targetBtns.forEach(b => b.classList.remove("is-selected"));
          btn.classList.add("is-selected");
          if (toInput) toInput.value = btn.dataset.tid || "";
          updateRevealVis(btn);
        });
      });

      const searchEl = root.querySelector(".reld-search");
      const fltBtns = [...root.querySelectorAll(".reld-flt")];
      let activeFlt = "all";
      const applyFilter = () => {
        const q = String(searchEl?.value || "").trim().toLowerCase();
        for (const btn of targetBtns) {
          const grp = btn.dataset.group || "";
          const txt = btn.dataset.search || "";
          const matchGrp = activeFlt === "all" || grp === activeFlt;
          const matchTxt = !q || txt.includes(q);
          btn.style.display = (matchGrp && matchTxt) ? "" : "none";
        }
      };
      searchEl?.addEventListener("input", applyFilter);
      fltBtns.forEach(fb => fb.addEventListener("click", () => {
        fltBtns.forEach(b => b.classList.remove("is-on"));
        fb.classList.add("is-on");
        activeFlt = fb.dataset.flt || "all";
        applyFilter();
      }));

      const kindBtns = [...root.querySelectorAll(".reld-kind")];
      kindBtns.forEach(kb => kb.addEventListener("click", () => {
        kindBtns.forEach(b => b.classList.remove("is-on"));
        kb.classList.add("is-on");
        if (kindInput) kindInput.value = kb.dataset.kind || "contact";
      }));

      const trustBtns = [...root.querySelectorAll(".reld-trust-pip")];
      trustBtns.forEach(tb => tb.addEventListener("click", () => {
        trustBtns.forEach(b => b.classList.remove("is-on"));
        tb.classList.add("is-on");
        const val = Number(tb.dataset.trust) || 0;
        if (trustInput) trustInput.value = String(val);
        if (trustLbl) trustLbl.textContent = `${trustLabel(val)} (${formatTrustSigned(val)})`;
      }));
    }
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 620 }).render(true);
}

/**
 * Пульт ГМа: управление тем, какие НПС знакомы всем игрокам или конкретным персонажам (без раскрытия статов).
 */
export function openKnownNpcsManager({ focusNpcId = "", focusPcId = "" } = {}) {
  if (!globalThis.game?.user?.isGM) return;
  const reg = loadRelationsRegistry();
  const npcs = _allNpcActors();
  const pcs = _partyCharacters();

  if (!npcs.length) {
    ui.notifications?.info("В мире пока нет НПС-актёров (все персонажи принадлежат игрокам).");
    return;
  }

  let selectedId = (focusNpcId && npcs.some(a => a.id === focusNpcId)) ? focusNpcId : npcs[0].id;
  let listFilter = "all";
  let listSearch = "";

  const renderBody = () => {
    const curReg = loadRelationsRegistry();
    const visibleCount = npcs.filter(a => (curReg.knownNpcs[a.id]?.scope || "none") !== "none").length;
    const hiddenCount = npcs.length - visibleCount;
    const listHtml = npcs.map(a => {
      const kn = curReg.knownNpcs[a.id];
      const scope = kn?.scope || "none";
      const isShown = scope !== "none";
      const matchFlt = listFilter === "all" || (listFilter === "shown" ? isShown : !isShown);
      const matchQ = !listSearch || a.name.toLowerCase().includes(listSearch);
      const badgeCls = scope === "all" ? "is-known" : (scope === "selected" && kn?.allowedActorIds?.length ? "is-party" : "is-hidden");
      const badgeTxt = scope === "all" ? "Всем" : (scope === "selected" && kn?.allowedActorIds?.length ? `${kn.allowedActorIds.length} ПК` : "Скрыт");
      const toggleTip = scope === "all" ? "1 клик: скрыть от игроков" : "1 клик: открыть всем игрокам";
      return `
        <div class="relkm-row ${a.id === selectedId ? "is-on" : ""}" style="${matchFlt && matchQ ? "" : "display:none"}"
          data-nid="${esc(a.id)}" data-scope="${scope}" data-search="${esc(a.name.toLowerCase())}">
          <button type="button" class="relkm-sel cg-raw" data-nid="${esc(a.id)}">
            <img src="${esc(resolveActorPortrait(a, kn?.img || ""))}" alt=""/>
            <span class="relkm-nm">${esc(a.name)}</span>
          </button>
          <button type="button" class="relkm-qvis cg-raw reld-tag ${badgeCls}" data-qvis="${esc(a.id)}" data-tooltip="${esc(toggleTip)}">
            <i class="fa-solid ${isShown ? "fa-eye" : "fa-eye-slash"}" aria-hidden="true"></i> ${badgeTxt}
          </button>
        </div>`;
    }).join("");

    const selActor = npcs.find(a => a.id === selectedId) || npcs[0];
    const kn = curReg.knownNpcs[selActor.id] || {
      actorId: selActor.id,
      name: selActor.name,
      img: resolveActorPortrait(selActor),
      role: selActor.system?.archetype || "",
      faction: selActor.system?.lineageOrigin || "",
      status: "alive",
      publicNote: "",
      scope: "none",
      allowedActorIds: focusPcId ? [focusPcId] : []
    };

    const statusOpts = NPC_STATUSES.map(s =>
      `<option value="${s.key}" ${kn.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`
    ).join("");

    const pcChecks = pcs.length
      ? pcs.map(pc => {
        const checked = (kn.allowedActorIds || []).includes(pc.id) || (kn.scope === "none" && pc.id === focusPcId);
        return `
          <label class="relkm-pc-chk">
            <input type="checkbox" name="allowedPc" value="${esc(pc.id)}" ${checked ? "checked" : ""}/>
            <img src="${esc(resolveActorPortrait(pc))}" alt=""/>
            <span>${esc(pc.name)}</span>
          </label>`;
      }).join("")
      : `<div class="relkm-empty">Нет персонажей игроков</div>`;

    return `
      <div class="wh-relkm">
        <aside class="relkm-rail">
          <input type="search" class="relkm-search" value="${esc(listSearch)}" placeholder="Найти НПС…"/>
          <div class="relkm-flts">
            <button type="button" class="relkm-flt cg-raw ${listFilter === "all" ? "is-on" : ""}" data-km-flt="all">Все (${npcs.length})</button>
            <button type="button" class="relkm-flt cg-raw ${listFilter === "shown" ? "is-on" : ""}" data-km-flt="shown">Открыты (${visibleCount})</button>
            <button type="button" class="relkm-flt cg-raw ${listFilter === "hidden" ? "is-on" : ""}" data-km-flt="hidden">Скрыты (${hiddenCount})</button>
          </div>
          <div class="relkm-list">${listHtml}</div>
          <div class="relkm-bulk">
            <button type="button" class="relkm-bulk-btn cg-raw" data-km-bulk="all" data-tooltip="Открыть всех отображаемых НПС в списке для всех игроков"><i class="fa-solid fa-eye"></i> Всем</button>
            <button type="button" class="relkm-bulk-btn cg-raw" data-km-bulk="none" data-tooltip="Скрыть всех отображаемых НПС в списке от игроков"><i class="fa-solid fa-eye-slash"></i> Скрыть</button>
          </div>
        </aside>
        <section class="relkm-editor" data-nid="${esc(selActor.id)}">
          <div class="relkm-head">
            <img src="${esc(resolveActorPortrait(selActor, kn.img))}" alt=""/>
            <div>
              <b>${esc(selActor.name)}</b>
              <small>Переключатели видимости сохраняются мгновенно · игроки видят только досье без статов</small>
            </div>
          </div>

          <div class="reld-section">
            <span class="reld-lbl">Кому знаком этот НПС (мгновенно)</span>
            <div class="relkm-scopes">
              <label class="relkm-sc ${kn.scope === "none" ? "is-on" : ""}"><input type="radio" name="scope" value="none" ${kn.scope === "none" ? "checked" : ""}/><i class="fa-solid fa-eye-slash"></i><span>Скрыт</span></label>
              <label class="relkm-sc ${kn.scope === "all" ? "is-on" : ""}"><input type="radio" name="scope" value="all" ${kn.scope === "all" ? "checked" : ""}/><i class="fa-solid fa-eye"></i><span>Всем игрокам</span></label>
              <label class="relkm-sc ${kn.scope === "selected" ? "is-on" : ""}"><input type="radio" name="scope" value="selected" ${kn.scope === "selected" ? "checked" : ""}/><i class="fa-solid fa-users"></i><span>Выбранным ПК</span></label>
            </div>
          </div>

          <div class="relkm-pcs" style="${kn.scope === "selected" ? "" : "display:none"}">
            <span class="reld-lbl">Персонажи, знакомые с этим НПС</span>
            <div class="relkm-pc-grid">${pcChecks}</div>
          </div>

          <div class="relkm-grid2">
            <label class="reld-fld">
              <span class="reld-lbl">Титул / Роль</span>
              <input type="text" name="role" value="${esc(kn.role || "")}" maxlength="120" placeholder="Инквизитор, Капитан, Скупщик…"/>
            </label>
            <label class="reld-fld">
              <span class="reld-lbl">Фракция / Место</span>
              <input type="text" name="faction" value="${esc(kn.faction || "")}" maxlength="120" placeholder="Ордо Еретикус, Порт-Странник…"/>
            </label>
          </div>

          <label class="reld-fld">
            <span class="reld-lbl">Статус (виден игрокам)</span>
            <select name="status">${statusOpts}</select>
          </label>

          <label class="reld-fld">
            <span class="reld-lbl">Публичное досье (известно игрокам)</span>
            <textarea name="publicNote" rows="3" maxlength="1200" placeholder="Что персонажи знают об этом НПС: приметы, репутация, последняя встреча…">${esc(kn.publicNote || "")}</textarea>
          </label>

          <div class="relkm-actions">
            <button type="button" class="relkm-save cg-raw"><i class="fa-solid fa-floppy-disk"></i> Сохранить досье</button>
          </div>
        </section>
      </div>`;
  };

  let dlg = null;
  const wire = (html) => {
    const root = html?.[0] || html;
    if (!root) return;
    const rerender = () => {
      const scrollTop = root.querySelector(".relkm-list")?.scrollTop || 0;
      const wrap = root.querySelector(".wh-relkm");
      if (wrap) {
        wrap.outerHTML = renderBody();
        const nextList = root.querySelector(".relkm-list");
        if (nextList) nextList.scrollTop = scrollTop;
        wire(root);
      }
    };

    const readEditorPayload = () => {
      const ed = root.querySelector(".relkm-editor");
      const aid = ed?.dataset?.nid || selectedId;
      const actor = npcs.find(a => a.id === aid);
      const scope = ed?.querySelector("input[name=scope]:checked")?.value || "none";
      const allowedActorIds = [...(ed?.querySelectorAll("input[name=allowedPc]:checked") || [])].map(i => i.value);
      return {
        actor,
        payload: {
          actorId: aid,
          name: actor?.name || "",
          img: resolveActorPortrait(actor),
          scope,
          allowedActorIds,
          role: ed?.querySelector("input[name=role]")?.value || "",
          faction: ed?.querySelector("input[name=faction]")?.value || "",
          status: ed?.querySelector("select[name=status]")?.value || "alive",
          publicNote: ed?.querySelector("textarea[name=publicNote]")?.value || ""
        }
      };
    };

    const searchEl = root.querySelector(".relkm-search");
    const rows = [...root.querySelectorAll(".relkm-row")];
    const applyListFilter = () => {
      listSearch = String(searchEl?.value || "").trim().toLowerCase();
      rows.forEach(r => {
        const isShown = (r.dataset.scope || "none") !== "none";
        const matchFlt = listFilter === "all" || (listFilter === "shown" ? isShown : !isShown);
        const matchQ = !listSearch || (r.dataset.search || "").includes(listSearch);
        r.style.display = (matchFlt && matchQ) ? "" : "none";
      });
    };
    searchEl?.addEventListener("input", applyListFilter);

    root.querySelectorAll(".relkm-flt[data-km-flt]").forEach(fb => {
      fb.addEventListener("click", () => {
        listFilter = fb.dataset.kmFlt || "all";
        root.querySelectorAll(".relkm-flt").forEach(b => b.classList.toggle("is-on", b === fb));
        applyListFilter();
      });
    });

    root.querySelectorAll(".relkm-sel[data-nid]").forEach(btn => btn.addEventListener("click", () => {
      selectedId = btn.dataset.nid || selectedId;
      rerender();
    }));

    // Мгновенный 1-клик переключатель видимости прямо в строке списка (Скрыт ↔ Всем)
    root.querySelectorAll(".relkm-qvis[data-qvis]").forEach(btn => btn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const aid = btn.dataset.qvis || "";
      const actor = npcs.find(a => a.id === aid);
      if (!aid || !actor) return;
      const curReg = loadRelationsRegistry();
      const prev = curReg.knownNpcs[aid] || null;
      const nextScope = prev?.scope === "all" ? "none" : "all";
      const ok = await setKnownNpc({
        ...(prev || {}),
        actorId: aid,
        name: actor.name,
        img: resolveActorPortrait(actor, prev?.img || ""),
        scope: nextScope
      });
      if (ok) rerender();
    }));

    // Массовое открытие/скрытие всех видимых по текущему фильтру НПС
    root.querySelectorAll(".relkm-bulk-btn[data-km-bulk]").forEach(btn => btn.addEventListener("click", async () => {
      const targetScope = btn.dataset.kmBulk === "all" ? "all" : "none";
      const visibleIds = rows.filter(r => r.style.display !== "none").map(r => r.dataset.nid).filter(Boolean);
      if (!visibleIds.length) return;
      const curReg = loadRelationsRegistry();
      let changed = 0;
      for (const aid of visibleIds) {
        const actor = npcs.find(a => a.id === aid);
        if (!actor) continue;
        const prev = curReg.knownNpcs[aid] || null;
        if ((prev?.scope || "none") === targetScope) continue;
        const ok = await setKnownNpc({
          ...(prev || {}),
          actorId: aid,
          name: actor.name,
          img: resolveActorPortrait(actor, prev?.img || ""),
          scope: targetScope
        });
        if (ok) changed++;
      }
      if (changed) {
        ui.notifications?.info(targetScope === "all" ? `Открыто для всех игроков: ${changed} НПС.` : `Скрыто от игроков: ${changed} НПС.`);
        rerender();
      }
    }));

    // Мгновенное сохранение при клике на Скрыт / Всем игрокам / Выбранным ПК или галочки ПК
    const pcsWrap = root.querySelector(".relkm-pcs");
    const scopeLabels = [...root.querySelectorAll(".relkm-sc")];
    root.querySelectorAll("input[name=scope]").forEach(rad => {
      rad.addEventListener("change", async () => {
        scopeLabels.forEach(l => l.classList.toggle("is-on", Boolean(l.querySelector("input:checked"))));
        if (pcsWrap) pcsWrap.style.display = rad.value === "selected" ? "" : "none";
        const { payload } = readEditorPayload();
        const ok = await setKnownNpc(payload);
        if (ok) rerender();
      });
    });

    root.querySelectorAll("input[name=allowedPc]").forEach(chk => {
      chk.addEventListener("change", async () => {
        const { payload } = readEditorPayload();
        const ok = await setKnownNpc(payload);
        if (ok) rerender();
      });
    });

    root.querySelector(".relkm-save")?.addEventListener("click", async () => {
      const { actor, payload } = readEditorPayload();
      const ok = await setKnownNpc(payload);
      if (ok) {
        ui.notifications?.info(`Досье НПС «${actor?.name || ""}» сохранено.`);
        rerender();
      }
    });
  };

  dlg = new WhDialog({
    title: "Знакомые НПС — Допуск для игроков",
    content: renderBody(),
    buttons: {
      close: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Закрыть" }
    },
    default: "close",
    render: wire
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog", "wh-relkm-dialog"], width: 740 });
  dlg.render(true);
}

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
      const km = relationKindMeta(link.kind);
      return `
        <div class="reldos-rel">
          <img src="${esc(op.img)}" alt=""/>
          <div class="reldos-rel-tx">
            <b>${esc(op.name)}</b>
            <small style="color:${km.color}">${esc(km.label)}${link.label ? ` · ${esc(link.label)}` : ""}</small>
          </div>
          <span class="reldos-trust">${formatTrustSigned(link.trust)}</span>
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
