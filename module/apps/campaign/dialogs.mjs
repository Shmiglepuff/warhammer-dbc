// module/apps/campaign/dialogs.mjs
// Диалоги редактирования сущностей «Штаба Кампании» (WhDialog в стиле Реликвария):
// Профиль, Свита (с привязкой актёра Foundry и FilePicker), Высшее командование,
// Кампании с причинами побед/поражений, Подразделения, Операции, Разведка врага,
// Дела, Заметки, Скрытность и Логистика.

import {
  CAMPAIGN_STATUSES, OPERATION_STATUSES, UNIT_ECHELONS, UNIT_STATUSES,
  THREAT_LEVELS, CASE_STATUSES, CASE_PRIORITIES, NOTE_TAGS, MEMBER_STATUSES,
  getCampaignModeDef
} from "../../constants/campaign-modes.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { listWorldStarSystems } from "./shared-ui.mjs";

function openFilePicker(cur, onPick) {
  const FP = globalThis.foundry?.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
  if (!FP) return;
  new FP({ type: "image", current: cur || "", callback: p => onPick(p) }).render(true);
}

function wirePickButtons(html) {
  const root = html?.[0] || html;
  if (!root?.querySelectorAll) return;
  root.querySelectorAll("[data-cm-pick]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const inp = root.querySelector(`input[name="${btn.dataset.cmPick}"]`);
      if (!inp) return;
      openFilePicker(inp.value, path => { inp.value = path; });
    });
  });
}

function sysOptions(selectedId = "") {
  const list = listWorldStarSystems();
  return `<option value="">— не привязано —</option>${list.map(s =>
    `<option value="${esc(s.id)}" ${s.id === selectedId ? "selected" : ""}>${esc(s.name)}</option>`
  ).join("")}`;
}

function actorOptions(selectedId = "") {
  const actors = (globalThis.game?.actors?.contents || [])
    .filter(a => a.type === "character" || a.type === "daemon" || a.type === "demonPrince")
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  return `<option value="">— свободный НПС / не привязан —</option>${actors.map(a =>
    `<option value="${esc(a.id)}" ${a.id === selectedId ? "selected" : ""}>${esc(a.name)}</option>`
  ).join("")}`;
}

function formVal(html, name) {
  const root = html?.[0] || html;
  const el = root?.querySelector?.(`[name="${name}"]`);
  if (!el) return "";
  if (el.type === "checkbox") return el.checked;
  return el.value;
}

export function openCampaignProfileDialog(cm, onSave) {
  const def = getCampaignModeDef(cm.mode);
  const p = cm.profile || {};
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Название штаба / ячейки / отряда</span>
        <input type="text" name="name" value="${esc(p.name)}" placeholder="${esc(def.tabLabel)}"/>
      </label>
      <label class="cm-fld"><span>Девиз / Кредо</span>
        <input type="text" name="motto" value="${esc(p.motto)}" placeholder="Короткий девиз…"/>
      </label>
      ${def.terms?.subFieldOptions?.length ? `<label class="cm-fld"><span>${esc(def.terms.subFieldLabel || "Принадлежность")}</span>
        <select name="subChoice">${def.terms.subFieldOptions.map(o => `<option value="${esc(o)}" ${p.subChoice === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>
      </label>` : ""}
      <label class="cm-fld"><span>Текущая система сектора</span>
        <select name="currentSystemId">${sysOptions(p.currentSystemId)}</select>
      </label>
      <label class="cm-fld"><span>Текущая планета / театр</span>
        <input type="text" name="currentPlanet" value="${esc(p.currentPlanet)}" placeholder="Напр. Улей Тарсус"/>
      </label>
      <label class="cm-fld"><span>Эмблема / герб (путь к изображению)</span>
        <div class="cm-pick-row"><input type="text" name="crest" value="${esc(p.crest)}"/><button type="button" data-cm-pick="crest"><i class="fa-solid fa-folder-open"></i></button></div>
      </label>
    </div>
    <label class="cm-fld"><span>Главная текущая задача / директива</span>
      <textarea name="currentObjective" rows="3" placeholder="Опишите текущую миссию кампании…">${esc(p.currentObjective)}</textarea>
    </label>
  </form>`;

  new WhDialog({
    title: `Профиль — ${def.tabLabel}`,
    content,
    render: wirePickButtons,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          name: formVal(html, "name"),
          motto: formVal(html, "motto"),
          subChoice: formVal(html, "subChoice") || p.subChoice,
          currentSystemId: formVal(html, "currentSystemId"),
          currentPlanet: formVal(html, "currentPlanet"),
          crest: formVal(html, "crest"),
          currentObjective: formVal(html, "currentObjective")
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 560 }).render(true);
}

export function openSuperiorDialog(sup, modeDef, onSave) {
  const s = sup || {};
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Привязать к актёру Foundry</span>
        <select name="actorId">${actorOptions(s.actorId)}</select>
      </label>
      <label class="cm-fld"><span>Имя покровителя / командира</span>
        <input type="text" name="name" value="${esc(s.name)}" placeholder="Напр. Лорд-Инквизитор Кайус"/>
      </label>
      <label class="cm-fld"><span>Титул / звание</span>
        <input type="text" name="title" value="${esc(s.title || modeDef.terms?.superiorTitle || "")}"/>
      </label>
      <label class="cm-fld"><span>Портрет / токен</span>
        <div class="cm-pick-row"><input type="text" name="img" value="${esc(s.img)}"/><button type="button" data-cm-pick="img"><i class="fa-solid fa-folder-open"></i></button></div>
      </label>
    </div>
    <label class="cm-fld"><span>Зона полномочий / директивы</span>
      <input type="text" name="zone" value="${esc(s.zone)}" placeholder="Напр. Конклав сектора, выдача санкций"/>
    </label>
    <label class="cm-fld"><span>Заметки</span>
      <textarea name="note" rows="3">${esc(s.note)}</textarea>
    </label>
  </form>`;

  new WhDialog({
    title: modeDef.terms?.superiorTitle || "Высшее командование",
    content,
    render: wirePickButtons,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          actorId: formVal(html, "actorId"),
          name: formVal(html, "name"),
          title: formVal(html, "title"),
          zone: formVal(html, "zone"),
          img: formVal(html, "img"),
          note: formVal(html, "note")
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 540 }).render(true);
}

export function openRetinueMemberDialog(member, allMembers, modeDef, onSave) {
  const m = member || {
    name: "", title: "", role: modeDef.terms?.roles?.[0] || "", zone: "",
    ring: allMembers.some(x => x.ring === "center") ? "inner" : "center",
    parentId: "", actorId: "", img: "", status: "active",
    strength: 10, maxStrength: 10, loyalty: 75,
    planetStealth: 80, sectorStealth: 90, coverIdentity: "", note: "", gmNote: ""
  };
  const roleDatalist = (modeDef.terms?.roles || []).map(r => `<option value="${esc(r)}"></option>`).join("");
  const parentOpts = `<option value="">— подчиняется центру —</option>${allMembers
    .filter(x => x.id !== m.id && x.ring !== "outer")
    .map(x => `<option value="${esc(x.id)}" ${x.id === m.parentId ? "selected" : ""}>${esc(x.name)} (${esc(x.role || x.ring)})</option>`).join("")}`;

  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Актёр Foundry (игрок / НПС)</span>
        <select name="actorId">${actorOptions(m.actorId)}</select>
      </label>
      <label class="cm-fld"><span>Имя (если пусто — возьмётся с актёра)</span>
        <input type="text" name="name" value="${esc(m.name)}" placeholder="Имя персонажа или отделения"/>
      </label>
      <label class="cm-fld"><span>Роль в Свите</span>
        <input type="text" name="role" list="cm-role-opts" value="${esc(m.role)}" placeholder="Напр. Дознаватель / Сенешаль"/>
        <datalist id="cm-role-opts">${roleDatalist}</datalist>
      </label>
      <label class="cm-fld"><span>Титул / позывной</span>
        <input type="text" name="title" value="${esc(m.title)}" placeholder="Напр. Правая рука"/>
      </label>
      <label class="cm-fld"><span>Кольцо радиального меню</span>
        <select name="ring">
          <option value="center" ${m.ring === "center" ? "selected" : ""}>Центр — ${esc(modeDef.terms?.leaderTitle || "Командир")}</option>
          <option value="inner"  ${m.ring === "inner"  ? "selected" : ""}>Внутреннее — ${esc(modeDef.terms?.innerLabel || "Офицеры")}</option>
          <option value="outer"  ${m.ring === "outer"  ? "selected" : ""}>Внешнее — ${esc(modeDef.terms?.outerLabel || "Агенты / Отряды")}</option>
        </select>
      </label>
      <label class="cm-fld"><span>Подчинение (связь на орбите)</span>
        <select name="parentId">${parentOpts}</select>
      </label>
      <label class="cm-fld"><span>Статус</span>
        <select name="status">${Object.values(MEMBER_STATUSES).map(s => `<option value="${s.key}" ${m.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>Свой портрет / токен</span>
        <div class="cm-pick-row"><input type="text" name="img" value="${esc(m.img)}"/><button type="button" data-cm-pick="img"><i class="fa-solid fa-folder-open"></i></button></div>
      </label>
    </div>
    <label class="cm-fld"><span>Зона ответственности</span>
      <input type="text" name="zone" value="${esc(m.zone)}" placeholder="За что отвечает в группе / на корабле / в операции…"/>
    </label>
    <div class="cm-dlg-grid is-3">
      ${modeDef.retinueBadge === "stealth" ? `
        <label class="cm-fld"><span>Скрытность · Планета (%)</span><input type="number" name="planetStealth" min="0" max="100" value="${m.planetStealth ?? 80}"/></label>
        <label class="cm-fld"><span>Скрытность · Сектор (%)</span><input type="number" name="sectorStealth" min="0" max="100" value="${m.sectorStealth ?? 90}"/></label>
        <label class="cm-fld"><span>Легенда / Прикрытие</span><input type="text" name="coverIdentity" value="${esc(m.coverIdentity || "")}" placeholder="Документы и роль"/></label>
      ` : ""}
      ${modeDef.retinueBadge === "strength" ? `
        <label class="cm-fld"><span>Текущий состав</span><input type="number" name="strength" min="0" value="${m.strength ?? 10}"/></label>
        <label class="cm-fld"><span>Полный штат</span><input type="number" name="maxStrength" min="1" value="${m.maxStrength ?? 10}"/></label>
      ` : ""}
      ${modeDef.retinueBadge === "loyalty" ? `
        <label class="cm-fld"><span>Лояльность (%)</span><input type="number" name="loyalty" min="0" max="100" value="${m.loyalty ?? 75}"/></label>
      ` : ""}
    </div>
    <label class="cm-fld"><span>Заметки (видят игроки)</span>
      <textarea name="note" rows="2">${esc(m.note)}</textarea>
    </label>
    <label class="cm-fld"><span>Секреты (только ГМ)</span>
      <textarea name="gmNote" rows="2">${esc(m.gmNote)}</textarea>
    </label>
  </form>`;

  new WhDialog({
    title: member ? `Участник Свиты — ${member.name}` : "Новый участник Свиты",
    content,
    render: html => {
      wirePickButtons(html);
      const root = html?.[0] || html;
      const sel = root?.querySelector?.('select[name="actorId"]');
      const nameIn = root?.querySelector?.('input[name="name"]');
      sel?.addEventListener("change", () => {
        const a = globalThis.game?.actors?.get?.(sel.value);
        if (a && nameIn && !nameIn.value.trim()) nameIn.value = a.name;
      });
    },
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => {
          const root = html?.[0] || html;
          const fieldEl = (name) => root?.querySelector?.(`[name="${name}"]`) || null;
          const numField = (name, prev, fallback) => {
            const el = fieldEl(name);
            if (!el) return prev ?? fallback;
            const raw = String(el.value ?? "").trim();
            if (raw === "") return prev ?? fallback;
            const n = Number(raw);
            return Number.isFinite(n) ? n : (prev ?? fallback);
          };
          const coverEl = fieldEl("coverIdentity");
          const aid = formVal(html, "actorId");
          const linked = aid ? globalThis.game?.actors?.get?.(aid) : null;
          onSave({
            actorId: aid,
            name: formVal(html, "name").trim() || linked?.name || "Участник Свиты",
            title: formVal(html, "title"),
            role: formVal(html, "role"),
            zone: formVal(html, "zone"),
            ring: formVal(html, "ring"),
            parentId: formVal(html, "parentId"),
            status: formVal(html, "status"),
            img: formVal(html, "img"),
            strength: numField("strength", m.strength, 10),
            maxStrength: numField("maxStrength", m.maxStrength, 10),
            loyalty: numField("loyalty", m.loyalty, 75),
            planetStealth: numField("planetStealth", m.planetStealth, 80),
            sectorStealth: numField("sectorStealth", m.sectorStealth, 90),
            coverIdentity: coverEl ? String(coverEl.value ?? "") : (m.coverIdentity ?? ""),
            note: formVal(html, "note"),
            gmNote: formVal(html, "gmNote")
          });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 600 }).render(true);
}

export function openCampaignDialog(camp, onSave) {
  const c = camp || {
    name: "", systemId: "", planetName: "", status: "stalemate", progress: 0,
    summary: "", victoryReasons: [], defeatReasons: [], gmNote: ""
  };
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Название кампании / фронта / рейда</span>
        <input type="text" name="name" value="${esc(c.name)}" placeholder="Напр. Битва за Улей Тарсус"/>
      </label>
      <label class="cm-fld"><span>Статус фронта</span>
        <select name="status">${Object.values(CAMPAIGN_STATUSES).map(s => `<option value="${s.key}" ${c.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>Система сектора</span>
        <select name="systemId">${sysOptions(c.systemId)}</select>
      </label>
      <label class="cm-fld"><span>Планета / сектор боёв</span>
        <input type="text" name="planetName" value="${esc(c.planetName)}" placeholder="Напр. Северный континент"/>
      </label>
      <label class="cm-fld"><span>Перевес фронта (−100 поражение … +100 победа)</span>
        <input type="number" name="progress" min="-100" max="100" value="${c.progress ?? 0}"/>
      </label>
    </div>
    <label class="cm-fld"><span>Оперативная обстановка</span>
      <textarea name="summary" rows="2">${esc(c.summary)}</textarea>
    </label>
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Причины побед и успеха (по одной на строку)</span>
        <textarea name="victoryReasons" rows="4" placeholder="Превосходство артиллерии&#10;Орбитальное прикрытие">${esc((c.victoryReasons || []).join("\n"))}</textarea>
      </label>
      <label class="cm-fld"><span>Причины поражений и угрозы (по одной на строку)</span>
        <textarea name="defeatReasons" rows="4" placeholder="Перебои с прометием&#10;Фланговый обход врага">${esc((c.defeatReasons || []).join("\n"))}</textarea>
      </label>
    </div>
    <label class="cm-fld"><span>Заметки ГМа</span>
      <textarea name="gmNote" rows="2">${esc(c.gmNote)}</textarea>
    </label>
  </form>`;

  new WhDialog({
    title: camp ? `Кампания — ${camp.name}` : "Новая боевая кампания",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          name: formVal(html, "name") || "Боевая кампания",
          status: formVal(html, "status"),
          systemId: formVal(html, "systemId"),
          planetName: formVal(html, "planetName"),
          progress: Number(formVal(html, "progress")) || 0,
          summary: formVal(html, "summary"),
          victoryReasons: formVal(html, "victoryReasons").split(/\r?\n/).map(s => s.trim()).filter(Boolean),
          defeatReasons: formVal(html, "defeatReasons").split(/\r?\n/).map(s => s.trim()).filter(Boolean),
          gmNote: formVal(html, "gmNote")
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 620 }).render(true);
}

export function openUnitDialog(unit, allUnits, onSave) {
  const u = unit || {
    name: "", echelon: "regiment", parentId: "", commander: "", systemId: "",
    strength: 100, maxStrength: 100, readiness: 85, status: "ready", note: ""
  };
  const parentOpts = `<option value="">— верхний уровень —</option>${allUnits
    .filter(x => x.id !== u.id)
    .map(x => `<option value="${esc(x.id)}" ${x.id === u.parentId ? "selected" : ""}>${esc(x.name)}</option>`).join("")}`;

  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Название подразделения</span>
        <input type="text" name="name" value="${esc(u.name)}" placeholder="Напр. 1-я Штурмовая рота"/>
      </label>
      <label class="cm-fld"><span>Уровень иерархии</span>
        <select name="echelon">${Object.values(UNIT_ECHELONS).map(e => `<option value="${e.key}" ${u.echelon === e.key ? "selected" : ""}>${esc(e.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>В подчинении у</span>
        <select name="parentId">${parentOpts}</select>
      </label>
      <label class="cm-fld"><span>Командир</span>
        <input type="text" name="commander" value="${esc(u.commander)}"/>
      </label>
      <label class="cm-fld"><span>Дислокация (система)</span>
        <select name="systemId">${sysOptions(u.systemId)}</select>
      </label>
      <label class="cm-fld"><span>Статус</span>
        <select name="status">${Object.values(UNIT_STATUSES).map(s => `<option value="${s.key}" ${u.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select>
      </label>
    </div>
    <div class="cm-dlg-grid is-3">
      <label class="cm-fld"><span>Текущая численность</span><input type="number" name="strength" min="0" value="${u.strength}"/></label>
      <label class="cm-fld"><span>Штат (макс.)</span><input type="number" name="maxStrength" min="1" value="${u.maxStrength}"/></label>
      <label class="cm-fld"><span>Боеготовность (%)</span><input type="number" name="readiness" min="0" max="100" value="${u.readiness}"/></label>
    </div>
    <label class="cm-fld"><span>Примечания / дислокация</span>
      <textarea name="note" rows="2">${esc(u.note)}</textarea>
    </label>
  </form>`;

  new WhDialog({
    title: unit ? `Подразделение — ${unit.name}` : "Новое подразделение",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          name: formVal(html, "name") || "Подразделение",
          echelon: formVal(html, "echelon"),
          parentId: formVal(html, "parentId"),
          commander: formVal(html, "commander"),
          systemId: formVal(html, "systemId"),
          status: formVal(html, "status"),
          strength: Number(formVal(html, "strength")) || 0,
          maxStrength: Math.max(1, Number(formVal(html, "maxStrength")) || 1),
          readiness: Number(formVal(html, "readiness")) || 0,
          note: formVal(html, "note")
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 580 }).render(true);
}

export function openOperationDialog(op, camps, units, onSave) {
  const o = op || { name: "", campaignId: "", systemId: "", unitId: "", status: "active", objective: "", outcomeReason: "", note: "", gmNote: "" };
  const campOpts = `<option value="">— отдельная операция —</option>${(camps || []).map(c => `<option value="${esc(c.id)}" ${c.id === o.campaignId ? "selected" : ""}>${esc(c.name)}</option>`).join("")}`;
  const unitOpts = `<option value="">— не назначено —</option>${(units || []).map(u => `<option value="${esc(u.id)}" ${u.id === o.unitId ? "selected" : ""}>${esc(u.name)}</option>`).join("")}`;

  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Название операции</span>
        <input type="text" name="name" value="${esc(o.name)}" placeholder="Напр. Операция «Молот»"/>
      </label>
      <label class="cm-fld"><span>Статус</span>
        <select name="status">${Object.values(OPERATION_STATUSES).map(s => `<option value="${s.key}" ${o.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>В рамках кампании</span><select name="campaignId">${campOpts}</select></label>
      <label class="cm-fld"><span>Задействованное подразделение</span><select name="unitId">${unitOpts}</select></label>
      <label class="cm-fld"><span>Система</span><select name="systemId">${sysOptions(o.systemId)}</select></label>
    </div>
    <label class="cm-fld"><span>Цель операции</span><textarea name="objective" rows="2">${esc(o.objective)}</textarea></label>
    <label class="cm-fld"><span>Ход / причина успеха или провала</span><textarea name="outcomeReason" rows="2">${esc(o.outcomeReason)}</textarea></label>
    <label class="cm-fld"><span>Заметки ГМа</span><textarea name="gmNote" rows="2">${esc(o.gmNote)}</textarea></label>
  </form>`;

  new WhDialog({
    title: op ? `Операция — ${op.name}` : "Новая операция",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          name: formVal(html, "name") || "Операция",
          status: formVal(html, "status"),
          campaignId: formVal(html, "campaignId"),
          unitId: formVal(html, "unitId"),
          systemId: formVal(html, "systemId"),
          objective: formVal(html, "objective"),
          outcomeReason: formVal(html, "outcomeReason"),
          gmNote: formVal(html, "gmNote")
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 580 }).render(true);
}

export function openEnemyDialog(enemy, onSave) {
  const e = enemy || { name: "", faction: "", threat: 3, systemId: "", strength: "", img: "", tactics: "", weaknesses: "", desc: "", gmNote: "" };
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Название противника / группировки</span>
        <input type="text" name="name" value="${esc(e.name)}" placeholder="Напр. Когорта Багровой Звезды"/>
      </label>
      <label class="cm-fld"><span>Фракция / природа угрозы</span>
        <input type="text" name="faction" value="${esc(e.faction)}" placeholder="Напр. Еретики / Орки / Друкхари"/>
      </label>
      <label class="cm-fld"><span>Уровень угрозы</span>
        <select name="threat">${Object.values(THREAT_LEVELS).map(t => `<option value="${t.key}" ${Number(e.threat) === t.key ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>Оценка сил</span>
        <input type="text" name="strength" value="${esc(e.strength)}" placeholder="Напр. ~3 полка, 1 крейсер"/>
      </label>
      <label class="cm-fld"><span>Последний контакт (система)</span>
        <select name="systemId">${sysOptions(e.systemId)}</select>
      </label>
      <label class="cm-fld"><span>Изображение / эмблема</span>
        <div class="cm-pick-row"><input type="text" name="img" value="${esc(e.img)}"/><button type="button" data-cm-pick="img"><i class="fa-solid fa-folder-open"></i></button></div>
      </label>
    </div>
    <label class="cm-fld"><span>Полное описание и разведданные (можно дополнять по ходу игры)</span>
      <textarea name="desc" rows="4">${esc(e.desc)}</textarea>
    </label>
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Известная тактика</span><textarea name="tactics" rows="2">${esc(e.tactics)}</textarea></label>
      <label class="cm-fld"><span>Уязвимости и контрмеры</span><textarea name="weaknesses" rows="2">${esc(e.weaknesses)}</textarea></label>
    </div>
    <label class="cm-fld"><span>Истинные планы (только ГМ)</span><textarea name="gmNote" rows="2">${esc(e.gmNote)}</textarea></label>
  </form>`;

  new WhDialog({
    title: enemy ? `Разведдосье — ${enemy.name}` : "Новое досье противника",
    content,
    render: wirePickButtons,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          name: formVal(html, "name") || "Противник",
          faction: formVal(html, "faction"),
          threat: Number(formVal(html, "threat")) || 3,
          strength: formVal(html, "strength"),
          systemId: formVal(html, "systemId"),
          img: formVal(html, "img"),
          desc: formVal(html, "desc"),
          tactics: formVal(html, "tactics"),
          weaknesses: formVal(html, "weaknesses"),
          gmNote: formVal(html, "gmNote")
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 620 }).render(true);
}

export function openCaseDialog(caseItem, members, onSave) {
  const c = caseItem || { title: "", isMain: false, status: "active", priority: "normal", systemId: "", planetName: "", leadAgentId: "", summary: "", clues: "", gmNote: "" };
  const leadOpts = `<option value="">— вся ячейка —</option>${(members || []).map(m => `<option value="${esc(m.id)}" ${m.id === c.leadAgentId ? "selected" : ""}>${esc(m.name)}</option>`).join("")}`;
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Название дела / расследования</span>
        <input type="text" name="title" value="${esc(c.title)}" placeholder="Напр. Дело №404: Культ в шпиле"/>
      </label>
      <label class="cm-fld"><span>Статус</span>
        <select name="status">${Object.values(CASE_STATUSES).map(s => `<option value="${s.key}" ${c.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>Приоритет</span>
        <select name="priority">${Object.values(CASE_PRIORITIES).map(p => `<option value="${p.key}" ${c.priority === p.key ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>Ответственный агент</span>
        <select name="leadAgentId">${leadOpts}</select>
      </label>
      <label class="cm-fld"><span>Система</span><select name="systemId">${sysOptions(c.systemId)}</select></label>
      <label class="cm-fld"><span>Планета / локация</span><input type="text" name="planetName" value="${esc(c.planetName)}"/></label>
    </div>
    <label class="sx-check"><input type="checkbox" name="isMain" ${c.isMain ? "checked" : ""}/> Сделать текущим основным делом</label>
    <label class="cm-fld"><span>Фабула дела</span><textarea name="summary" rows="3">${esc(c.summary)}</textarea></label>
    <label class="cm-fld"><span>Ключевые улики и зацепки</span><textarea name="clues" rows="2">${esc(c.clues)}</textarea></label>
    <label class="cm-fld"><span>Истина (только ГМ)</span><textarea name="gmNote" rows="2">${esc(c.gmNote)}</textarea></label>
  </form>`;

  new WhDialog({
    title: caseItem ? `Дело — ${caseItem.title}` : "Новое дело / расследование",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          title: formVal(html, "title") || "Дело",
          status: formVal(html, "status"),
          priority: formVal(html, "priority"),
          leadAgentId: formVal(html, "leadAgentId"),
          systemId: formVal(html, "systemId"),
          planetName: formVal(html, "planetName"),
          isMain: Boolean(formVal(html, "isMain")),
          summary: formVal(html, "summary"),
          clues: formVal(html, "clues"),
          gmNote: formVal(html, "gmNote")
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 600 }).render(true);
}

export function openNoteDialog(note, cases, onSave) {
  const n = note || { title: "", tag: "clue", caseId: "", systemId: "", author: game.user?.name || "", body: "", gmOnly: false };
  const caseOpts = `<option value="">— общая заметка —</option>${(cases || []).map(c => `<option value="${esc(c.id)}" ${c.id === n.caseId ? "selected" : ""}>${esc(c.title)}</option>`).join("")}`;
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Заголовок заметки / записки</span>
        <input type="text" name="title" value="${esc(n.title)}" placeholder="Напр. Шифр из доков"/>
      </label>
      <label class="cm-fld"><span>Категория</span>
        <select name="tag">${Object.values(NOTE_TAGS).map(t => `<option value="${t.key}" ${n.tag === t.key ? "selected" : ""}>${esc(t.label)}</option>`).join("")}</select>
      </label>
      <label class="cm-fld"><span>Связанное дело</span><select name="caseId">${caseOpts}</select></label>
      <label class="cm-fld"><span>Система</span><select name="systemId">${sysOptions(n.systemId)}</select></label>
    </div>
    <label class="cm-fld"><span>Текст заметки</span><textarea name="body" rows="4">${esc(n.body)}</textarea></label>
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Автор / источник</span><input type="text" name="author" value="${esc(n.author)}"/></label>
      <label class="sx-check"><input type="checkbox" name="gmOnly" ${n.gmOnly ? "checked" : ""}/> Скрыть от игроков (только ГМ)</label>
    </div>
  </form>`;

  new WhDialog({
    title: note ? `Заметка — ${note.title}` : "Новая заметка по делу",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => onSave({
          title: formVal(html, "title") || "Заметка",
          tag: formVal(html, "tag"),
          caseId: formVal(html, "caseId"),
          systemId: formVal(html, "systemId"),
          author: formVal(html, "author"),
          body: formVal(html, "body"),
          gmOnly: Boolean(formVal(html, "gmOnly")),
          at: n.at || Date.now()
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 560 }).render(true);
}

export function openLogisticsDialog(warfront, modeDef, onSave) {
  const axes = modeDef.logisticsAxes || [];
  const rows = axes.map(ax => {
    const cur = warfront.logistics?.[ax.key] || { value: 75, note: "" };
    return `<div class="cm-log-edit-row">
      <label class="cm-fld"><span><i class="fa-solid ${ax.icon}"></i> ${esc(ax.label)} (%)</span>
        <input type="number" name="val_${ax.key}" min="0" max="100" value="${cur.value ?? 75}"/>
      </label>
      <label class="cm-fld"><span>Пояснение / состояние линии</span>
        <input type="text" name="note_${ax.key}" value="${esc(cur.note || "")}" placeholder="Причина профицита или дефицита…"/>
      </label>
    </div>`;
  }).join("");

  new WhDialog({
    title: modeDef.terms?.logisticsTitle || "Логистика и снабжение",
    content: `<form class="cm-dlg-form">${rows}</form>`,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Сохранить",
        callback: html => {
          const next = {};
          for (const ax of axes) {
            next[ax.key] = {
              value: Math.max(0, Math.min(100, Math.round(Number(formVal(html, `val_${ax.key}`)) || 0))),
              trend: 0,
              note: formVal(html, `note_${ax.key}`)
            };
          }
          onSave(next);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 600 }).render(true);
}

export function openStealthIncidentDialog(members, onSave) {
  const targetOpts = `
    <option value="group:planet">Вся группа — На планете</option>
    <option value="group:sector">Вся группа — В секторе</option>
    ${(members || []).map(m => `<option value="m:${esc(m.id)}:planet">${esc(m.name)} — На планете</option>
      <option value="m:${esc(m.id)}:sector">${esc(m.name)} — В секторе</option>`).join("")}`;
  const content = `<form class="cm-dlg-form">
    <div class="cm-dlg-grid">
      <label class="cm-fld"><span>Область скрытности</span><select name="target">${targetOpts}</select></label>
      <label class="cm-fld"><span>Изменение скрытности (напр. −15 или +10)</span><input type="number" name="delta" min="-100" max="100" value="-10"/></label>
    </div>
    <label class="cm-fld"><span>Причина засвета / заметания следов</span>
      <input type="text" name="reason" placeholder="Напр. Перестрелка в доках / подкуп офицера Арбитрес"/>
    </label>
  </form>`;

  new WhDialog({
    title: "Событие Скрытности",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Применить",
        callback: html => onSave({
          target: formVal(html, "target"),
          delta: Number(formVal(html, "delta")) || 0,
          reason: formVal(html, "reason") || "Изменение обстановки"
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 520 }).render(true);
}

export function openCoverIdentityDialog(member, onSave) {
  const content = `<form class="cm-dlg-form">
    <label class="cm-fld"><span>Новая легенда / документы прикрытия для «${esc(member.name)}»</span>
      <input type="text" name="cover" value="${esc(member.coverIdentity || "")}" placeholder="Напр. Младший инспектор Администратума"/>
    </label>
    <label class="sx-check"><input type="checkbox" name="boost" checked/> Улучшить планетарную скрытность агента (+15%)</label>
  </form>`;
  new WhDialog({
    title: "Смена прикрытия агента",
    content,
    buttons: {
      save: {
        icon: '<i class="fa-solid fa-mask"></i>',
        label: "Обновить легенду",
        callback: html => onSave({
          cover: formVal(html, "cover"),
          boost: Boolean(formVal(html, "boost"))
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "save"
  }, { width: 460 }).render(true);
}
