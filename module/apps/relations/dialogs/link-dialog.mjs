// module/apps/relations/dialogs/link-dialog.mjs
// Диалог создания и редактирования связи между персонажами, знакомыми НПС и фракциями.

import {
  RELATION_KINDS,
  TRUST_SCALE,
  LINK_VISIBILITY_MODES,
  normalizeLinkVisibility,
  npcStatusMeta,
  trustLabel,
  formatTrustSigned,
  clampAffinity,
  affinityLabel,
  affinityColor,
  formatAffinitySigned,
  trustToAffinity,
  affinityToTrust
} from "../../../constants/relations.mjs";
import { esc } from "../../../helpers/html.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import {
  loadRelationsRegistry,
  getLinkableTargetsFor,
  resolveNodeProfile,
  upsertRelationLink,
  deleteRelationLink
} from "../store.mjs";
import { renderPersonalKindButtons, wireAffinityControls, wireSearchFilter } from "./shared.mjs";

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

  const personalKindsHtml = renderPersonalKindButtons(initPersonalKind);

  const trustHtml = TRUST_SCALE.map(t => `
    <button type="button" class="reld-trust-pip cg-raw ${t.val === initTrust ? "is-on" : ""} ${t.val < 0 ? "is-neg" : (t.val > 0 ? "is-pos" : "is-zero")}"
      data-trust="${t.val}" data-tooltip="${esc(t.label)} (${formatTrustSigned(t.val)})">${formatTrustSigned(t.val)}</button>
  `).join("");

  const hasFactions = targets.some(t => t.isFaction);
  const initToProf = isEdit ? resolveNodeProfile(initToId, reg, user) : null;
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
            <img src="${esc(initToProf.img)}" alt=""/>
            <b>${esc(initToProf.name)}</b>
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
        const nextBondScope = q("input[name=bondScope]")?.value === "personal" ? "personal" : "official";
        const affinityVal = clampAffinity(q("input[name=affinity]")?.value ?? 0);
        const trustVal = nextBondScope === "personal"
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
          bondScope: nextBondScope,
          ...(nextBondScope === "official" ? { kind: q("input[name=kind]")?.value || "contact" } : {}),
          personalKind: q("input[name=personalKind]")?.value || "colleague",
          trust: trustVal,
          affinity: nextBondScope === "personal" ? affinityVal : trustToAffinity(trustVal),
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
      const offPane = root.querySelector(".reld-official-pane");
      const perPane = root.querySelector(".reld-personal-pane");
      const revealWrap = root.querySelector(".reld-reveal-wrap");

      const updateRevealVis = (btn) => {
        if (!revealWrap) return;
        const isNpc = btn?.dataset?.isNpc === "1";
        const isKnown = btn?.dataset?.isKnown === "1";
        revealWrap.style.display = (isNpc && !isKnown) ? "" : "none";
      };

      const { rows: targetBtns } = wireSearchFilter(root, { rowSelector: ".reld-target", groupKey: "group" });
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

      const setAffDisplay = wireAffinityControls(root);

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
