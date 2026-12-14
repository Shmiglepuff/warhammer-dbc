// module/apps/relations/dialogs.mjs
// Диалоги системы связей (DialogV2 / WhDialog):
//   1. openRelationLinkDialog — создание / редактирование связи между персонажами и знакомыми НПС.
//   2. openKnownNpcsManager   — пульт ГМа «Знакомые НПС» (открытие доступа игрокам без показа статблока).
//   3. openNpcDossierDialog   — безопасное досье знакомого НПС для игрока (портрет, роль, фракция, заметка).

import {
  RELATION_KINDS,
  PERSONAL_RELATION_KINDS,
  NPC_STATUSES,
  TRUST_SCALE,
  FACTION_TYPES,
  FACTION_CREST_PRESETS,
  DEFAULT_FACTION_IMG,
  LINK_VISIBILITY_MODES,
  normalizeLinkVisibility,
  relationKindMeta,
  personalKindMeta,
  linkKindMeta,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned,
  clampAffinity,
  affinityLabel,
  affinityColor,
  formatAffinitySigned,
  trustToAffinity,
  affinityToTrust
} from "../../constants/relations.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import {
  loadRelationsRegistry,
  getLinkableTargetsFor,
  resolveNodeProfile,
  resolveActorPortrait,
  getActorRelations,
  ownedActorIdsForUser,
  upsertRelationLink,
  deleteRelationLink,
  setKnownNpc,
  upsertFaction,
  deleteFaction,
  setFactionPlayerAttitude,
  createNodeAliases,
  restoreNodesToBoard,
  saveRelationsLayout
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
export function openRelationLinkDialog({ fromActorId, toActorId = "", link = null, bondScope = "" } = {}) {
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

  const initScope = link?.bondScope === "personal" ? "personal" : (bondScope === "personal" ? "personal" : "official");
  const initKind = link?.kind || "contact";
  const initPersonalKind = link?.personalKind || "colleague";
  const initTrust = Number.isFinite(Number(link?.trust)) ? Number(link.trust) : 0;
  const initAffinity = link?.bondScope === "personal" && Number.isFinite(Number(link?.affinity))
    ? clampAffinity(link.affinity)
    : (Number.isFinite(Number(link?.affinity)) ? clampAffinity(link.affinity) : trustToAffinity(initTrust));
  const initLabel = link?.label || "";
  const initNote = link?.note || "";
  const initGmNote = isGM ? (link?.gmNote || "") : "";
  const initMutual = link ? Boolean(link.mutual) : true;
  const initVis = normalizeLinkVisibility(link?.visibility, Boolean(link?.gmHidden));
  const visModes = isGM ? LINK_VISIBILITY_MODES : LINK_VISIBILITY_MODES.filter(m => m.key !== "gm");
  const initVisSafe = visModes.some(m => m.key === initVis) ? initVis : "public";
  const visTabsHtml = visModes.map(m => `
    <button type="button" class="reld-vis-btn cg-raw ${m.key === initVisSafe ? "is-on" : ""} ${m.key === "gm" ? "is-gm" : (m.key === "participants" ? "is-pact" : "")}"
      data-vis="${m.key}" data-tooltip="${esc(m.desc)}">
      <i class="fa-solid ${m.icon}"></i> ${esc(m.label)}
    </button>
  `).join("");

  const targetListHtml = targets.map(t => {
    const st = npcStatusMeta(t.status);
    const sel = t.id === initToId ? "is-selected" : "";
    const tag = t.isFaction
      ? `<span class="reld-tag is-faction">Фракция</span>`
      : (t.isParty
        ? `<span class="reld-tag is-party">Партия</span>`
        : (t.isKnown ? `<span class="reld-tag is-known">Знаком</span>` : `<span class="reld-tag is-hidden">Скрыт</span>`));
    const grp = t.isFaction ? "faction" : (t.isParty ? "party" : (t.isKnown ? "known" : "hidden"));
    const sub = [t.role, t.faction].filter(Boolean).join(" · ");
    return `
      <button type="button" class="reld-target cg-raw ${sel}"
        data-tid="${esc(t.id)}"
        data-search="${esc(`${t.name} ${t.role} ${t.faction}`.toLowerCase())}"
        data-group="${grp}"
        data-is-npc="${(!t.isParty && !t.isFaction) ? "1" : "0"}"
        data-is-known="${t.isKnown ? "1" : "0"}">
        <img src="${esc(t.img)}" alt=""/>
        <span class="reld-tinfo">
          <b>${esc(t.name)}</b>
          ${sub ? `<small>${esc(sub)}</small>` : ""}
        </span>
        <span class="reld-tmeta">
          ${tag}
          ${!t.isFaction && t.status !== "alive" ? `<span class="reld-st" style="--stc:${st.color}" data-tooltip="${esc(st.label)}"><i class="fa-solid ${st.icon}"></i></span>` : ""}
        </span>
      </button>`;
  }).join("");

  const kindsHtml = RELATION_KINDS.map(k => `
    <button type="button" class="reld-kind cg-raw ${k.key === initKind ? "is-on" : ""}"
      data-kind="${k.key}" style="--rk:${k.color}" data-tooltip="${esc(k.desc)}">
      <i class="fa-solid ${k.icon}"></i><span>${esc(k.label)}</span>
    </button>
  `).join("");

  const personalKindsHtml = PERSONAL_RELATION_KINDS.map(k => `
    <button type="button" class="reld-pkind cg-raw ${k.key === initPersonalKind ? "is-on" : ""}"
      data-pkind="${k.key}" data-def-aff="${k.defaultAffinity}" style="--rk:${k.color}" data-tooltip="${esc(k.desc)}">
      <i class="fa-solid ${k.icon}"></i><span>${esc(k.label)}</span>
    </button>
  `).join("");

  const trustHtml = TRUST_SCALE.map(t => `
    <button type="button" class="reld-trust-pip cg-raw ${t.val === initTrust ? "is-on" : ""} ${t.val < 0 ? "is-neg" : (t.val > 0 ? "is-pos" : "is-zero")}"
      data-trust="${t.val}" data-tooltip="${esc(t.label)} (${formatTrustSigned(t.val)})">${formatTrustSigned(t.val)}</button>
  `).join("");

  const hasFactions = targets.some(t => t.isFaction);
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
          <span class="reld-lbl">Связанный узел</span>
          <div class="reld-fixed-card">
            <img src="${esc(resolveNodeProfile(initToId, reg, user).img)}" alt=""/>
            <b>${esc(resolveNodeProfile(initToId, reg, user).name)}</b>
          </div>
        </div>`
      : `<div class="reld-pick-wrap">
          <div class="reld-pick-head">
            <span class="reld-lbl">${isGM ? "Выберите персонажа, НПС или фракцию" : "Знакомые НПС, сопартийцы и фракции"}</span>
            <input type="search" class="reld-search" placeholder="Поиск по имени или фракции…"/>
          </div>
          <div class="reld-filter-row">
            <button type="button" class="reld-flt cg-raw is-on" data-flt="all">Все (${targets.length})</button>
            <button type="button" class="reld-flt cg-raw" data-flt="party">Партия</button>
            <button type="button" class="reld-flt cg-raw" data-flt="known">Знакомые</button>
            ${hasFactions ? `<button type="button" class="reld-flt cg-raw" data-flt="faction">Фракции</button>` : ""}
            ${isGM ? `<button type="button" class="reld-flt cg-raw" data-flt="hidden">Скрытые НПС</button>` : ""}
          </div>
          <div class="reld-targets">${targetListHtml}</div>
          <input type="hidden" name="toId" value="${esc(initToId)}"/>
        </div>`}

      <div class="reld-section">
        <span class="reld-lbl">Контур отношений</span>
        <div class="reld-scope-tabs">
          <button type="button" class="reld-scope-btn cg-raw ${initScope === "official" ? "is-on" : ""}" data-bscope="official">
            <i class="fa-solid fa-scroll"></i> Официальные связи <em>(−3…+3)</em>
          </button>
          <button type="button" class="reld-scope-btn cg-raw ${initScope === "personal" ? "is-on" : ""}" data-bscope="personal">
            <i class="fa-solid fa-heart-pulse"></i> Личные связи <em>(−100…+100)</em>
          </button>
        </div>
        <input type="hidden" name="bondScope" value="${initScope}"/>
      </div>

      <div class="reld-official-pane" style="${initScope === "official" ? "" : "display:none"}">
        <div class="reld-section">
          <span class="reld-lbl">Тип официальной связи</span>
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
      </div>

      <div class="reld-personal-pane" style="${initScope === "personal" ? "" : "display:none"}">
        <div class="reld-section">
          <span class="reld-lbl">Личный статус</span>
          <div class="reld-pkinds">${personalKindsHtml}</div>
          <input type="hidden" name="personalKind" value="${esc(initPersonalKind)}"/>
        </div>

        <div class="reld-section">
          <div class="reld-trust-head">
            <span class="reld-lbl">Уровень личных взаимоотношений (−100…+100)</span>
            <em class="reld-aff-cur" style="color:${affinityColor(initAffinity)}">${esc(affinityLabel(initAffinity))} (${formatAffinitySigned(initAffinity)})</em>
          </div>
          <div class="reld-aff-box">
            <input type="range" class="reld-aff-range" name="affinity" min="-100" max="100" step="1" value="${initAffinity}"/>
            <div class="reld-aff-steps">
              <button type="button" class="cg-raw reld-aff-step" data-d="-25">−25</button>
              <button type="button" class="cg-raw reld-aff-step" data-d="-10">−10</button>
              <button type="button" class="cg-raw reld-aff-step" data-d="-5">−5</button>
              <button type="button" class="cg-raw reld-aff-step" data-set="0">0</button>
              <button type="button" class="cg-raw reld-aff-step" data-d="5">+5</button>
              <button type="button" class="cg-raw reld-aff-step" data-d="10">+10</button>
              <button type="button" class="cg-raw reld-aff-step" data-d="25">+25</button>
            </div>
          </div>
        </div>
      </div>

      <label class="reld-fld">
        <span class="reld-lbl">Краткая подпись связи (отображается на графе)</span>
        <input type="text" name="label" value="${esc(initLabel)}" maxlength="140" placeholder="Напр.: Информатор в шпиле, Спас из засады, Долг крови…"/>
      </label>

      <label class="reld-fld">
        <span class="reld-lbl">Заметки</span>
        <textarea name="note" rows="3" maxlength="1200" placeholder="Подробности знакомства, договорённости, услуги…">${esc(initNote)}</textarea>
      </label>

      <div class="reld-section">
        <span class="reld-lbl">Направление стрелки на схеме</span>
        <div class="reld-dir-tabs">
          <button type="button" class="reld-dir-btn cg-raw ${initMutual ? "is-on" : ""}" data-dir="mutual" data-tooltip="Взаимная связь без стрелки (видна у обеих сторон)">
            <i class="fa-solid fa-arrows-left-right"></i> Без стрелки
          </button>
          <button type="button" class="reld-dir-btn cg-raw ${!initMutual ? "is-on" : ""}" data-dir="forward" data-tooltip="Стрелка направления от ${esc(fromProf.name)} к выбранной цели">
            <i class="fa-solid fa-arrow-right"></i> От ${esc(fromProf.name.slice(0, 16))}
          </button>
          <button type="button" class="reld-dir-btn cg-raw" data-dir="reverse" data-tooltip="Стрелка направления от цели к ${esc(fromProf.name)}">
            <i class="fa-solid fa-arrow-left"></i> К ${esc(fromProf.name.slice(0, 16))}
          </button>
        </div>
        <input type="hidden" name="dirMode" value="${initMutual ? "mutual" : "forward"}"/>
      </div>

      <div class="reld-section">
        <span class="reld-lbl">Кто видит эту связь</span>
        <div class="reld-vis-tabs ${isGM ? "is-3" : "is-2"}">${visTabsHtml}</div>
        <input type="hidden" name="visibility" value="${initVisSafe}"/>
      </div>

      <div class="reld-checks">
        ${isGM ? `
          <label class="reld-chk reld-reveal-wrap" style="display:none"><input type="checkbox" name="revealNpc" checked/><span>Открыть этого НПС как знакомого для <b>${esc(fromProf.name)}</b></span></label>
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
          ui.notifications?.warn("Выберите персонажа, НПС или фракцию из списка.");
          return;
        }
        const bondScope = q("input[name=bondScope]")?.value === "personal" ? "personal" : "official";
        const affinityVal = clampAffinity(q("input[name=affinity]")?.value ?? 0);
        const trustVal = bondScope === "personal"
          ? affinityToTrust(affinityVal)
          : (Number(q("input[name=trust]")?.value) || 0);
        const dirMode = q("input[name=dirMode]")?.value || "mutual";
        const isReverse = dirMode === "reverse";
        const baseFrom = isEdit ? link.fromId : fromActorId;
        const baseTo = isEdit ? link.toId : targetId;
        const visVal = normalizeLinkVisibility(q("input[name=visibility]")?.value, false);
        const visOut = isGM ? visVal : (visVal === "participants" ? "participants" : "public");
        const payload = {
          ...(isEdit ? { id: link.id } : {}),
          fromId: isReverse ? baseTo : baseFrom,
          toId: isReverse ? baseFrom : baseTo,
          bondScope,
          ...(bondScope === "official" ? { kind: q("input[name=kind]")?.value || "contact" } : {}),
          personalKind: q("input[name=personalKind]")?.value || "colleague",
          trust: trustVal,
          affinity: bondScope === "personal" ? affinityVal : trustToAffinity(trustVal),
          label: q("input[name=label]")?.value || "",
          note: q("textarea[name=note]")?.value || "",
          mutual: dirMode === "mutual",
          visibility: visOut,
          ...(isGM ? {
            gmNote: q("textarea[name=gmNote]")?.value || "",
            gmHidden: visOut === "gm"
          } : {})
        };
        const revealChk = isGM && q("input[name=revealNpc]");
        const revealWrap = isGM && q(".reld-reveal-wrap");
        const revealNpcTo = (revealChk && revealWrap && revealWrap.style.display !== "none" && revealChk.checked && visOut !== "gm")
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
      const scopeInput = root.querySelector("input[name=bondScope]");
      const kindInput = root.querySelector("input[name=kind]");
      const pkindInput = root.querySelector("input[name=personalKind]");
      const trustInput = root.querySelector("input[name=trust]");
      const trustLbl = root.querySelector(".reld-trust-cur");
      const affRange = root.querySelector("input[name=affinity]");
      const affLbl = root.querySelector(".reld-aff-cur");
      const offPane = root.querySelector(".reld-official-pane");
      const perPane = root.querySelector(".reld-personal-pane");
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

      const scopeBtns = [...root.querySelectorAll(".reld-scope-tabs .reld-scope-btn")];
      scopeBtns.forEach(sb => sb.addEventListener("click", () => {
        const nextScope = sb.dataset.bscope === "personal" ? "personal" : "official";
        scopeBtns.forEach(b => b.classList.toggle("is-on", b === sb));
        if (scopeInput) scopeInput.value = nextScope;
        if (offPane) offPane.style.display = nextScope === "official" ? "" : "none";
        if (perPane) perPane.style.display = nextScope === "personal" ? "" : "none";
      }));

      const dirInput = root.querySelector("input[name=dirMode]");
      const dirBtns = [...root.querySelectorAll(".reld-dir-tabs .reld-dir-btn")];
      dirBtns.forEach(db => db.addEventListener("click", () => {
        const nextDir = db.dataset.dir || "mutual";
        dirBtns.forEach(b => b.classList.toggle("is-on", b === db));
        if (dirInput) dirInput.value = nextDir;
      }));

      const visInput = root.querySelector("input[name=visibility]");
      const visBtns = [...root.querySelectorAll(".reld-vis-tabs .reld-vis-btn")];
      visBtns.forEach(vb => vb.addEventListener("click", () => {
        const nextVis = vb.dataset.vis || "public";
        visBtns.forEach(b => b.classList.toggle("is-on", b === vb));
        if (visInput) visInput.value = nextVis;
      }));

      const kindBtns = [...root.querySelectorAll(".reld-kind")];
      kindBtns.forEach(kb => kb.addEventListener("click", () => {
        kindBtns.forEach(b => b.classList.remove("is-on"));
        kb.classList.add("is-on");
        if (kindInput) kindInput.value = kb.dataset.kind || "contact";
      }));

      const setAffDisplay = (val) => {
        const v = clampAffinity(val);
        if (affRange) affRange.value = String(v);
        if (affLbl) {
          affLbl.textContent = `${affinityLabel(v)} (${formatAffinitySigned(v)})`;
          affLbl.style.color = affinityColor(v);
        }
        root.querySelectorAll(".reld-fpc-in").forEach(inp => {
          inp.placeholder = formatAffinitySigned(v);
        });
      };
      affRange?.addEventListener("input", () => setAffDisplay(affRange.value));
      root.querySelectorAll(".reld-aff-step").forEach(btn => btn.addEventListener("click", () => {
        if ("set" in btn.dataset) setAffDisplay(Number(btn.dataset.set) || 0);
        else setAffDisplay((Number(affRange?.value) || 0) + (Number(btn.dataset.d) || 0));
      }));

      const pkindBtns = [...root.querySelectorAll(".reld-pkind")];
      pkindBtns.forEach(kb => kb.addEventListener("click", () => {
        pkindBtns.forEach(b => b.classList.remove("is-on"));
        kb.classList.add("is-on");
        if (pkindInput) pkindInput.value = kb.dataset.pkind || "colleague";
        if (!isEdit && kb.dataset.defAff != null) setAffDisplay(Number(kb.dataset.defAff));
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
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 640 }).render(true);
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
 * Диалог ГМа: создание или редактирование Фракции в Паутине Связей (с токеном, именем и отношением к игрокам).
 */
export function openFactionDialog({ faction = null, onSaved = null } = {}) {
  if (!globalThis.game?.user?.isGM) return;
  const isEdit = Boolean(faction?.id);
  const f = faction || {
    id: "", name: "", img: DEFAULT_FACTION_IMG, type: "dynasty",
    summary: "", gmNote: "", scope: "all", allowedActorIds: [],
    partyStanding: 0, standingByActor: {}
  };
  const pcs = _partyCharacters();
  const typeOpts = FACTION_TYPES.map(t =>
    `<option value="${t.key}" ${f.type === t.key ? "selected" : ""}>${esc(t.label)}</option>`
  ).join("");
  const presetsHtml = FACTION_CREST_PRESETS.map(p => `
    <button type="button" class="cg-raw reld-crest-pre ${f.img === p.img ? "is-on" : ""}" data-img="${esc(p.img)}" data-tooltip="${esc(p.label)}">
      <img src="${esc(p.img)}" alt=""/>
    </button>`).join("");

  const pcAllowedHtml = pcs.length
    ? pcs.map(pc => {
      const checked = (f.allowedActorIds || []).includes(pc.id);
      return `<label class="relkm-pc-chk"><input type="checkbox" name="allowedPc" value="${esc(pc.id)}" ${checked ? "checked" : ""}/><img src="${esc(resolveActorPortrait(pc))}" alt=""/><span>${esc(pc.name)}</span></label>`;
    }).join("")
    : `<div class="relkm-empty">Нет персонажей игроков</div>`;

  const pcStandingRows = pcs.length
    ? pcs.map(pc => {
      const hasOv = Object.prototype.hasOwnProperty.call(f.standingByActor || {}, pc.id);
      const val = hasOv ? clampAffinity(f.standingByActor[pc.id]) : "";
      return `<div class="reld-fpc-row">
        <img src="${esc(resolveActorPortrait(pc))}" alt=""/>
        <span>${esc(pc.name)}</span>
        <input type="number" class="reld-fpc-in" data-aid="${esc(pc.id)}" min="-100" max="100" value="${val}" placeholder="${formatAffinitySigned(f.partyStanding)}" data-tooltip="Особое отношение к ${esc(pc.name)} (−100…+100). Пусто = общее (${formatAffinitySigned(f.partyStanding)})"/>
      </div>`;
    }).join("")
    : "";

  const content = `
    <div class="wh-reld wh-fac-dlg">
      <div class="reld-fac-top">
        <div class="reld-fac-imgbox">
          <img class="reld-fac-preview" src="${esc(f.img || DEFAULT_FACTION_IMG)}" alt=""/>
          <button type="button" class="cg-raw reld-fac-pick" data-tooltip="Выбрать свой токен / герб фракции из файлов"><i class="fa-solid fa-image"></i> Токен</button>
          <input type="hidden" name="img" value="${esc(f.img || DEFAULT_FACTION_IMG)}"/>
        </div>
        <div class="reld-fac-fields">
          <label class="reld-fld">
            <span class="reld-lbl">Название фракции / дома / синдиката</span>
            <input type="text" name="name" value="${esc(f.name || "")}" maxlength="120" placeholder="Напр.: Торговая Гильдия Крюка, Ордо Ксенос…"/>
          </label>
          <label class="reld-fld">
            <span class="reld-lbl">Тип силы</span>
            <select name="type">${typeOpts}</select>
          </label>
        </div>
      </div>

      <div class="reld-section">
        <span class="reld-lbl">Готовые гербы (или загрузите свой токен кнопкой «Токен»)</span>
        <div class="reld-crest-grid">${presetsHtml}</div>
      </div>

      <div class="reld-section">
        <div class="reld-trust-head">
          <span class="reld-lbl">Отношение фракции к партии (−100…+100)</span>
          <em class="reld-aff-cur" style="color:${affinityColor(f.partyStanding)}">${esc(affinityLabel(f.partyStanding))} (${formatAffinitySigned(f.partyStanding)})</em>
        </div>
        <div class="reld-aff-box">
          <input type="range" class="reld-aff-range" name="partyStanding" min="-100" max="100" step="1" value="${clampAffinity(f.partyStanding)}"/>
          <div class="reld-aff-steps">
            <button type="button" class="cg-raw reld-aff-step" data-d="-25">−25</button>
            <button type="button" class="cg-raw reld-aff-step" data-d="-10">−10</button>
            <button type="button" class="cg-raw reld-aff-step" data-set="0">0</button>
            <button type="button" class="cg-raw reld-aff-step" data-d="10">+10</button>
            <button type="button" class="cg-raw reld-aff-step" data-d="25">+25</button>
          </div>
        </div>
      </div>

      ${pcStandingRows ? `<div class="reld-section">
        <span class="reld-lbl">Особое отношение фракции к отдельным ПК (необязательно, пусто = общее)</span>
        <div class="reld-fpc-list">${pcStandingRows}</div>
      </div>` : ""}

      <div class="reld-section">
        <span class="reld-lbl">Видимость фракции игрокам</span>
        <div class="relkm-scopes">
          <label class="relkm-sc ${f.scope === "none" ? "is-on" : ""}"><input type="radio" name="scope" value="none" ${f.scope === "none" ? "checked" : ""}/><i class="fa-solid fa-eye-slash"></i><span>Скрыта</span></label>
          <label class="relkm-sc ${f.scope === "all" ? "is-on" : ""}"><input type="radio" name="scope" value="all" ${f.scope === "all" ? "checked" : ""}/><i class="fa-solid fa-eye"></i><span>Всем игрокам</span></label>
          <label class="relkm-sc ${f.scope === "selected" ? "is-on" : ""}"><input type="radio" name="scope" value="selected" ${f.scope === "selected" ? "checked" : ""}/><i class="fa-solid fa-users"></i><span>Выбранным ПК</span></label>
        </div>
      </div>
      <div class="relkm-pcs" style="${f.scope === "selected" ? "" : "display:none"}">
        <div class="relkm-pc-grid">${pcAllowedHtml}</div>
      </div>

      <label class="reld-fld">
        <span class="reld-lbl">Публичное досье фракции (видно игрокам)</span>
        <textarea name="summary" rows="2" maxlength="1200" placeholder="Влияние, интересы, известные лидеры, репутация…">${esc(f.summary || "")}</textarea>
      </label>

      <label class="reld-fld is-gm">
        <span class="reld-lbl"><i class="fa-solid fa-eye-slash"></i> Секретная заметка ГМа (скрыта от игроков)</span>
        <textarea name="gmNote" rows="2" maxlength="1200" placeholder="Тайные планы, скрытые покровители, уязвимости…">${esc(f.gmNote || "")}</textarea>
      </label>
    </div>`;

  const buttons = {
    save: {
      icon: `<i class="fa-solid fa-check"></i>`,
      label: isEdit ? "Сохранить фракцию" : "Создать фракцию",
      callback: async (html) => {
        const root = html?.[0] || html;
        const q = (s) => root?.querySelector?.(s);
        const name = String(q("input[name=name]")?.value || "").trim();
        if (!name) {
          ui.notifications?.warn("Введите название фракции.");
          return;
        }
        const standingByActor = {};
        root?.querySelectorAll?.(".reld-fpc-in")?.forEach(inp => {
          const raw = String(inp.value || "").trim();
          if (raw !== "" && Number.isFinite(Number(raw))) {
            standingByActor[inp.dataset.aid] = clampAffinity(raw);
          }
        });
        const payload = {
          ...(isEdit ? { id: f.id } : {}),
          name,
          img: q("input[name=img]")?.value || DEFAULT_FACTION_IMG,
          type: q("select[name=type]")?.value || "other",
          partyStanding: clampAffinity(q("input[name=partyStanding]")?.value ?? 0),
          standingByActor,
          scope: q("input[name=scope]:checked")?.value || "all",
          allowedActorIds: [...(root?.querySelectorAll?.("input[name=allowedPc]:checked") || [])].map(i => i.value),
          summary: q("textarea[name=summary]")?.value || "",
          gmNote: q("textarea[name=gmNote]")?.value || ""
        };
        const ok = await upsertFaction(payload);
        if (ok) {
          ui.notifications?.info(isEdit ? `Фракция «${name}» обновлена.` : `Фракция «${name}» добавлена в Паутину Связей.`);
          if (typeof onSaved === "function") onSaved(payload);
        }
      }
    },
    ...(isEdit ? {
      remove: {
        icon: `<i class="fa-solid fa-trash"></i>`,
        label: "Удалить",
        callback: async () => {
          await deleteFaction(f.id);
          ui.notifications?.info(`Фракция «${f.name}» удалена.`);
        }
      }
    } : {}),
    cancel: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Отмена" }
  };

  new WhDialog({
    title: isEdit ? `Фракция — ${f.name}` : "Новая фракция в Паутине Связей",
    content,
    buttons,
    default: "save",
    render: (html) => {
      const root = html?.[0] || html;
      if (!root) return;
      const imgIn = root.querySelector("input[name=img]");
      const prev = root.querySelector(".reld-fac-preview");
      const setImg = (src) => {
        if (!src) return;
        if (imgIn) imgIn.value = src;
        if (prev) prev.src = src;
        root.querySelectorAll(".reld-crest-pre").forEach(b => b.classList.toggle("is-on", b.dataset.img === src));
      };
      root.querySelector(".reld-fac-pick")?.addEventListener("click", () => {
        const FP = foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
        new FP({ type: "image", current: imgIn?.value || "", callback: (p) => setImg(p) }).browse();
      });
      root.querySelectorAll(".reld-crest-pre").forEach(btn =>
        btn.addEventListener("click", () => setImg(btn.dataset.img || ""))
      );

      const affRange = root.querySelector("input[name=partyStanding]");
      const affLbl = root.querySelector(".reld-aff-cur");
      const updAff = (val) => {
        const v = clampAffinity(val);
        if (affRange) affRange.value = String(v);
        if (affLbl) {
          affLbl.textContent = `${affinityLabel(v)} (${formatAffinitySigned(v)})`;
          affLbl.style.color = affinityColor(v);
        }
        root.querySelectorAll(".reld-fpc-in").forEach(inp => {
          inp.placeholder = formatAffinitySigned(v);
        });
      };
      affRange?.addEventListener("input", () => updAff(affRange.value));
      root.querySelectorAll(".reld-aff-step").forEach(btn => btn.addEventListener("click", () => {
        if ("set" in btn.dataset) updAff(Number(btn.dataset.set) || 0);
        else updAff((Number(affRange?.value) || 0) + (Number(btn.dataset.d) || 0));
      }));

      const pcsWrap = root.querySelector(".relkm-pcs");
      const scopeLabels = [...root.querySelectorAll(".relkm-sc")];
      root.querySelectorAll("input[name=scope]").forEach(rad => rad.addEventListener("change", () => {
        scopeLabels.forEach(l => l.classList.toggle("is-on", Boolean(l.querySelector("input:checked"))));
        if (pcsWrap) pcsWrap.style.display = rad.value === "selected" ? "" : "none";
      }));
    }
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 620 }).render(true);
}

/**
 * Диалог игрока (и ГМа): задать личное отношение своего персонажа к Фракции (−100…+100).
 */
export function openFactionAttitudeDialog({ factionId, actorId = "" } = {}) {
  const user = globalThis.game?.user;
  if (!user || !factionId) return;
  const reg = loadRelationsRegistry();
  const fac = reg.factions?.[factionId];
  if (!fac) return;

  const isGM = Boolean(user.isGM);
  const pcs = _partyCharacters();
  const ownedIds = new Set(ownedActorIdsForUser(user));
  const allowedPcs = isGM ? pcs : pcs.filter(p => ownedIds.has(p.id));
  if (!allowedPcs.length) {
    ui.notifications?.warn("У вас нет персонажа игрока, чтобы задать личное отношение к фракции.");
    return;
  }

  const initActorId = (actorId && allowedPcs.some(p => p.id === actorId)) ? actorId : allowedPcs[0].id;
  const curAtt = fac.playerAttitudes?.[initActorId] || { affinity: 0, personalKind: "colleague", note: "" };

  const pcOpts = allowedPcs.map(p =>
    `<option value="${esc(p.id)}" ${p.id === initActorId ? "selected" : ""}>${esc(p.name)}</option>`
  ).join("");
  const pkHtml = PERSONAL_RELATION_KINDS.map(k => `
    <button type="button" class="reld-pkind cg-raw ${k.key === curAtt.personalKind ? "is-on" : ""}"
      data-pkind="${k.key}" data-def-aff="${k.defaultAffinity}" style="--rk:${k.color}" data-tooltip="${esc(k.desc)}">
      <i class="fa-solid ${k.icon}"></i><span>${esc(k.label)}</span>
    </button>`).join("");

  const content = `
    <div class="wh-reld">
      <div class="reld-from">
        <img src="${esc(fac.img || DEFAULT_FACTION_IMG)}" alt=""/>
        <div>
          <small>Личное отношение персонажа к фракции</small>
          <b>${esc(fac.name)}</b>
        </div>
      </div>

      ${allowedPcs.length > 1 ? `
      <label class="reld-fld">
        <span class="reld-lbl">Персонаж</span>
        <select name="actorId">${pcOpts}</select>
      </label>` : `<input type="hidden" name="actorId" value="${esc(initActorId)}"/>`}

      <div class="reld-section">
        <span class="reld-lbl">Как персонаж воспринимает эту фракцию</span>
        <div class="reld-pkinds">${pkHtml}</div>
        <input type="hidden" name="personalKind" value="${esc(curAtt.personalKind || "colleague")}"/>
      </div>

      <div class="reld-section">
        <div class="reld-trust-head">
          <span class="reld-lbl">Личная оценка (−100…+100)</span>
          <em class="reld-aff-cur" style="color:${affinityColor(curAtt.affinity)}">${esc(affinityLabel(curAtt.affinity))} (${formatAffinitySigned(curAtt.affinity)})</em>
        </div>
        <div class="reld-aff-box">
          <input type="range" class="reld-aff-range" name="affinity" min="-100" max="100" step="1" value="${clampAffinity(curAtt.affinity)}"/>
          <div class="reld-aff-steps">
            <button type="button" class="cg-raw reld-aff-step" data-d="-25">−25</button>
            <button type="button" class="cg-raw reld-aff-step" data-d="-10">−10</button>
            <button type="button" class="cg-raw reld-aff-step" data-set="0">0</button>
            <button type="button" class="cg-raw reld-aff-step" data-d="10">+10</button>
            <button type="button" class="cg-raw reld-aff-step" data-d="25">+25</button>
          </div>
        </div>
      </div>

      <label class="reld-fld">
        <span class="reld-lbl">Личная заметка игрока</span>
        <textarea name="note" rows="3" maxlength="600" placeholder="Почему персонаж так относится к этой фракции, личные счёты или ожидания…">${esc(curAtt.note || "")}</textarea>
      </label>
    </div>`;

  const hasSaved = Boolean(fac.playerAttitudes?.[initActorId]);
  const buttons = {
    save: {
      icon: `<i class="fa-solid fa-check"></i>`,
      label: "Сохранить отношение",
      callback: async (html) => {
        const root = html?.[0] || html;
        const q = (s) => root?.querySelector?.(s);
        const aid = q("[name=actorId]")?.value || initActorId;
        const ok = await setFactionPlayerAttitude({
          factionId: fac.id,
          actorId: aid,
          affinity: clampAffinity(q("input[name=affinity]")?.value ?? 0),
          personalKind: q("input[name=personalKind]")?.value || "colleague",
          note: q("textarea[name=note]")?.value || ""
        });
        if (!ok) ui.notifications?.warn("Не удалось сохранить отношение (проверьте наличие ГМа в сети).");
      }
    },
    ...(hasSaved ? {
      clear: {
        icon: `<i class="fa-solid fa-eraser"></i>`,
        label: "Сбросить",
        callback: async (html) => {
          const root = html?.[0] || html;
          const aid = root?.querySelector?.("[name=actorId]")?.value || initActorId;
          await setFactionPlayerAttitude({ factionId: fac.id, actorId: aid, clear: true });
        }
      }
    } : {}),
    cancel: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Отмена" }
  };

  new WhDialog({
    title: `Моё отношение — ${fac.name}`,
    content,
    buttons,
    default: "save",
    render: (html) => {
      const root = html?.[0] || html;
      if (!root) return;
      const pkIn = root.querySelector("input[name=personalKind]");
      const affRange = root.querySelector("input[name=affinity]");
      const affLbl = root.querySelector(".reld-aff-cur");
      const noteEl = root.querySelector("textarea[name=note]");
      const pkBtns = [...root.querySelectorAll(".reld-pkind")];
      const setAff = (val) => {
        const v = clampAffinity(val);
        if (affRange) affRange.value = String(v);
        if (affLbl) {
          affLbl.textContent = `${affinityLabel(v)} (${formatAffinitySigned(v)})`;
          affLbl.style.color = affinityColor(v);
        }
        root.querySelectorAll(".reld-fpc-in").forEach(inp => {
          inp.placeholder = formatAffinitySigned(v);
        });
      };
      affRange?.addEventListener("input", () => setAff(affRange.value));
      root.querySelectorAll(".reld-aff-step").forEach(btn => btn.addEventListener("click", () => {
        if ("set" in btn.dataset) setAff(Number(btn.dataset.set) || 0);
        else setAff((Number(affRange?.value) || 0) + (Number(btn.dataset.d) || 0));
      }));
      pkBtns.forEach(btn => btn.addEventListener("click", () => {
        pkBtns.forEach(b => b.classList.remove("is-on"));
        btn.classList.add("is-on");
        if (pkIn) pkIn.value = btn.dataset.pkind || "colleague";
        if (btn.dataset.defAff != null) setAff(Number(btn.dataset.defAff));
      }));
      root.querySelector("select[name=actorId]")?.addEventListener("change", (ev) => {
        const nextAid = ev.currentTarget.value;
        const att = fac.playerAttitudes?.[nextAid] || { affinity: 0, personalKind: "colleague", note: "" };
        if (pkIn) pkIn.value = att.personalKind || "colleague";
        pkBtns.forEach(b => b.classList.toggle("is-on", b.dataset.pkind === (att.personalKind || "colleague")));
        setAff(att.affinity ?? 0);
        if (noteEl) noteEl.value = att.note || "";
      });
    }
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 520 }).render(true);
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
  const pcs = _partyCharacters();
  const npcs = _allNpcActors();
  const allActors = [
    ...pcs.map(a => ({ actor: a, isParty: true })),
    ...npcs.map(a => ({ actor: a, isParty: false }))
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
    const sub = [kn?.role || actor.system?.archetype || "", kn?.faction || actor.system?.lineageOrigin || ""].filter(Boolean).join(" · ");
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
            if (forceAlias || isOnB) {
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
      const searchEl = root.querySelector(".reld-search");
      const rows = [...root.querySelectorAll(".reld-tok-row")];
      const flts = [...root.querySelectorAll(".reld-flt")];
      let activeFlt = "all";
      const applyFlt = () => {
        const q = String(searchEl?.value || "").trim().toLowerCase();
        for (const r of rows) {
          const matchG = activeFlt === "all" || r.dataset.grp === activeFlt;
          const matchQ = !q || (r.dataset.search || "").includes(q);
          r.style.display = (matchG && matchQ) ? "" : "none";
        }
      };
      searchEl?.addEventListener("input", applyFlt);
      flts.forEach(fb => fb.addEventListener("click", () => {
        flts.forEach(b => b.classList.remove("is-on"));
        fb.classList.add("is-on");
        activeFlt = fb.dataset.flt || "all";
        applyFlt();
      }));
      rows.forEach(r => {
        const chk = r.querySelector("input[type=checkbox]");
        chk?.addEventListener("change", () => r.classList.toggle("is-selected", chk.checked));
      });
    }
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog"], width: 620 }).render(true);
}
