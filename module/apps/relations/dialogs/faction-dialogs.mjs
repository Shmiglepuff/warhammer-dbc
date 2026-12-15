// module/apps/relations/dialogs/faction-dialogs.mjs
// Диалоги фракций в Паутине Связей: редактор фракции (ГМ) и личное отношение персонажа к фракции.

import {
  FACTION_TYPES,
  FACTION_CREST_PRESETS,
  DEFAULT_FACTION_IMG,
  clampAffinity,
  affinityLabel,
  affinityColor,
  formatAffinitySigned
} from "../../../constants/relations.mjs";
import { esc } from "../../../helpers/html.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import {
  loadRelationsRegistry,
  resolveActorPortrait,
  ownedActorIdsForUser,
  upsertFaction,
  deleteFaction,
  setFactionPlayerAttitude
} from "../store.mjs";
import { partyCharacters, renderPersonalKindButtons, wireAffinityControls } from "./shared.mjs";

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
  const pcs = partyCharacters();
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

      wireAffinityControls(root, { rangeSelector: "input[name=partyStanding]" });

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
  const pcs = partyCharacters();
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
  const pkHtml = renderPersonalKindButtons(curAtt.personalKind);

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
      const noteEl = root.querySelector("textarea[name=note]");
      const pkBtns = [...root.querySelectorAll(".reld-pkind")];
      const setAff = wireAffinityControls(root);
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
