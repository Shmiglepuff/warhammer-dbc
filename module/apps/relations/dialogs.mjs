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

  const renderBody = () => {
    const curReg = loadRelationsRegistry();
    const listHtml = npcs.map(a => {
      const kn = curReg.knownNpcs[a.id];
      const scope = kn?.scope || "none";
      const badge = scope === "all"
        ? `<span class="reld-tag is-known">Всем</span>`
        : (scope === "selected" && kn?.allowedActorIds?.length
          ? `<span class="reld-tag is-party">${kn.allowedActorIds.length} ПК</span>`
          : `<span class="reld-tag is-hidden">Скрыт</span>`);
      return `
        <button type="button" class="relkm-row cg-raw ${a.id === selectedId ? "is-on" : ""}"
          data-nid="${esc(a.id)}" data-search="${esc(a.name.toLowerCase())}">
          <img src="${esc(a.img || "icons/svg/mystery-man.svg")}" alt=""/>
          <span class="relkm-nm">${esc(a.name)}</span>
          ${badge}
        </button>`;
    }).join("");

    const selActor = npcs.find(a => a.id === selectedId) || npcs[0];
    const kn = curReg.knownNpcs[selActor.id] || {
      actorId: selActor.id,
      name: selActor.name,
      img: selActor.img || "icons/svg/mystery-man.svg",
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
            <img src="${esc(pc.img || "icons/svg/mystery-man.svg")}" alt=""/>
            <span>${esc(pc.name)}</span>
          </label>`;
      }).join("")
      : `<div class="relkm-empty">Нет персонажей игроков</div>`;

    return `
      <div class="wh-relkm">
        <aside class="relkm-rail">
          <input type="search" class="relkm-search" placeholder="Найти НПС…"/>
          <div class="relkm-list">${listHtml}</div>
        </aside>
        <section class="relkm-editor" data-nid="${esc(selActor.id)}">
          <div class="relkm-head">
            <img src="${esc(selActor.img || "icons/svg/mystery-man.svg")}" alt=""/>
            <div>
              <b>${esc(selActor.name)}</b>
              <small>Игроки увидят только досье ниже — без статов и листа НПС</small>
            </div>
          </div>

          <div class="reld-section">
            <span class="reld-lbl">Кому знаком этот НПС</span>
            <div class="relkm-scopes">
              <label class="relkm-sc ${kn.scope === "none" ? "is-on" : ""}"><input type="radio" name="scope" value="none" ${kn.scope === "none" ? "checked" : ""}/><span>Скрыт</span></label>
              <label class="relkm-sc ${kn.scope === "all" ? "is-on" : ""}"><input type="radio" name="scope" value="all" ${kn.scope === "all" ? "checked" : ""}/><span>Всем игрокам</span></label>
              <label class="relkm-sc ${kn.scope === "selected" ? "is-on" : ""}"><input type="radio" name="scope" value="selected" ${kn.scope === "selected" ? "checked" : ""}/><span>Выбранным ПК</span></label>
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
            <button type="button" class="relkm-save cg-raw"><i class="fa-solid fa-floppy-disk"></i> Сохранить допуск</button>
          </div>
        </section>
      </div>`;
  };

  let dlg = null;
  const wire = (html) => {
    const root = html?.[0] || html;
    if (!root) return;
    const searchEl = root.querySelector(".relkm-search");
    const rows = [...root.querySelectorAll(".relkm-row")];
    searchEl?.addEventListener("input", () => {
      const q = String(searchEl.value || "").trim().toLowerCase();
      rows.forEach(r => { r.style.display = (!q || (r.dataset.search || "").includes(q)) ? "" : "none"; });
    });
    rows.forEach(r => r.addEventListener("click", () => {
      selectedId = r.dataset.nid || selectedId;
      const wrap = root.querySelector(".wh-relkm");
      if (wrap) {
        wrap.outerHTML = renderBody();
        wire(root);
      }
    }));

    const pcsWrap = root.querySelector(".relkm-pcs");
    const scopeLabels = [...root.querySelectorAll(".relkm-sc")];
    root.querySelectorAll("input[name=scope]").forEach(rad => {
      rad.addEventListener("change", () => {
        scopeLabels.forEach(l => l.classList.toggle("is-on", Boolean(l.querySelector("input:checked"))));
        if (pcsWrap) pcsWrap.style.display = rad.value === "selected" ? "" : "none";
      });
    });

    root.querySelector(".relkm-save")?.addEventListener("click", async () => {
      const ed = root.querySelector(".relkm-editor");
      const aid = ed?.dataset?.nid || selectedId;
      const actor = npcs.find(a => a.id === aid);
      const scope = ed?.querySelector("input[name=scope]:checked")?.value || "none";
      const allowedActorIds = [...(ed?.querySelectorAll("input[name=allowedPc]:checked") || [])].map(i => i.value);
      const ok = await setKnownNpc({
        actorId: aid,
        name: actor?.name || "",
        img: actor?.img || "icons/svg/mystery-man.svg",
        scope,
        allowedActorIds,
        role: ed?.querySelector("input[name=role]")?.value || "",
        faction: ed?.querySelector("input[name=faction]")?.value || "",
        status: ed?.querySelector("select[name=status]")?.value || "alive",
        publicNote: ed?.querySelector("textarea[name=publicNote]")?.value || ""
      });
      if (ok) {
        ui.notifications?.info(`Допуск НПС «${actor?.name || ""}» сохранён.`);
        const wrap = root.querySelector(".wh-relkm");
        if (wrap) {
          wrap.outerHTML = renderBody();
          wire(root);
        }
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
