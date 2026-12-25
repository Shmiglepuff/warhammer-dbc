// module/apps/campaign/controller.mjs
// Обработчик всех действий `data-pact="cm-*"` и изменений полей `campaign.*`
// для 10 режимов «Штаба Кампании» и единого радиального меню Свиты.

import {
  CAMPAIGN_MODES, CAMPAIGN_STATUSES, THREAT_LEVELS, CASE_STATUSES, NOTE_TAGS,
  getCampaignModeDef, buildCampaignPreset
} from "../../constants/campaign-modes.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { withProtectorateLock } from "../protectorate/actions.mjs";
import { getProtectorateState, saveProtectorateState } from "../protectorate/store.mjs";
import { resolveRetinueMemberDisplay, switchCampaignMode, clampRadialPos } from "./state.mjs";
import {
  openCampaignProfileDialog, openSuperiorDialog, openRetinueMemberDialog,
  openCampaignDialog, openUnitDialog, openOperationDialog, openEnemyDialog,
  openCaseDialog, openNoteDialog, openLogisticsDialog,
  openStealthIncidentDialog, openCoverIdentityDialog
} from "./dialogs.mjs";
import {
  openEvidenceDialog, nextEvidenceStatus, applyCampaignStealthDelta, openCombatStealthDialog
} from "./evidence-board.mjs";
import {
  syncCampaignUnitsToBattleHQ, pullBattleCasualtiesToCampaign
} from "./battle-bridge.mjs";
import {
  rollRetinueAssistCheck, openRetinueDowntime, openRetinueActionsDialog, wireRetinueRadialDrag
} from "./radial-retinue.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rid = () => globalThis.foundry?.utils?.randomID?.() || ("c" + Math.random().toString(36).slice(2, 10));

async function postCampaignCard({ title, subtitle = "", body = "", accent = "#e8ca82" }) {
  if (!globalThis.ChatMessage?.create) return;
  const content = `<div class="wh-chat-card" style="border-left:3px solid ${esc(accent)};padding:6px 10px;">
    <div style="font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:${esc(accent)}">${esc(title)}</div>
    ${subtitle ? `<div style="font-size:11px;opacity:.82;margin-bottom:4px">${esc(subtitle)}</div>` : ""}
    <div style="white-space:pre-wrap;line-height:1.38">${esc(body)}</div>
  </div>`;
  await globalThis.ChatMessage.create({ content });
}

async function mutateCampaign(mutator, render) {
  if (!globalThis.game?.user?.isGM) {
    ui.notifications?.warn("Изменять данные Штаба Кампании может только Мастер.");
    return false;
  }
  return withProtectorateLock(async () => {
    const st = getProtectorateState();
    if (await mutator(st.campaign, st) === false) return false;
    if (!await saveProtectorateState(st)) return false;
    render?.();
    return true;
  });
}

/** Сохранить пользовательскую позицию участника Свиты на радиальной Астролябии (600×600 viewBox). */
export async function saveRetinueMemberPosition(memberId, x, y, render = null) {
  if (!memberId) return false;
  const pos = clampRadialPos(x, y);
  return mutateCampaign(cm => {
    const tgt = cm.retinue?.members?.find(m => m.id === memberId);
    if (!tgt) return false;
    if (tgt.posX === pos.x && tgt.posY === pos.y) return false;
    tgt.posX = pos.x;
    tgt.posY = pos.y;
  }, render);
}

/** Подключить перетаскивание профилей Свиты в контейнере вкладки Протектората с автосохранением. */
export function wireCampaignRetinueDrag(container, { render } = {}) {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  if (!container || !isGM) return;
  wireRetinueRadialDrag(container, {
    isGM,
    onMoveCommit: (memberId, x, y) => saveRetinueMemberPosition(memberId, x, y, () => {
      if (container.dataset.cmDragging === "1") return;
      const doc = container.ownerDocument || globalThis.document;
      const activeNode = doc?.activeElement?.closest?.(".cm-rad-node[data-id]");
      const focusedId = (activeNode && container.contains(activeNode)) ? activeNode.dataset.id : "";
      render?.();
      if (focusedId) {
        for (const el of container.querySelectorAll(".cm-rad-node[data-id]")) {
          if (el.dataset.id === focusedId) { el.focus?.({ preventScroll: true }); break; }
        }
      }
    })
  });
}

function setMainCase(cm, main) {
  for (const c of cm.inquisition.cases) c.isMain = c.id === main?.id;
  cm.profile.currentPlanet = main?.planetName || "";
  cm.profile.currentSystemId = main?.systemId || "";
  cm.profile.currentObjective = main?.title || "";
}

export async function handleCampaignFieldChange(field, render) {
  const path = String(field?.dataset?.pfield || "");
  if (!path.startsWith("campaign.")) return false;
  if (!globalThis.game?.user?.isGM) return true;
  const st = getProtectorateState();
  const val = field.value;
  if (path === "campaign.mode" && CAMPAIGN_MODES[val]) {
    st.campaign = switchCampaignMode(st.campaign, val);
    const def = getCampaignModeDef(val);
    await saveProtectorateState(st);
    ui.notifications?.info(`Режим кампании: «${def.label}».`);
    render?.();
    return true;
  }
  if (path === "campaign.profile.subChoice") {
    st.campaign.profile.subChoice = String(val || "");
    await saveProtectorateState(st);
    render?.();
    return true;
  }
  return false;
}

export async function handleCampaignAction(act, btn, D, { render }) {
  if (!String(act || "").startsWith("cm-")) return false;
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const id = btn?.dataset?.id || "";

  // ── Локальные UI-действия (доступны всем игрокам без записи в мир) ──
  if (act === "cm-stage") { D.cmStage = btn.dataset.stage || "front"; render(); return true; }
  if (act === "cm-ret-view") { D.cmRetView = btn.dataset.view === "hierarchy" ? "hierarchy" : "radial"; render(); return true; }
  if (act === "cm-note-filter") { D.cmNoteTag = btn.dataset.tag || ""; render(); return true; }
  if (act === "cm-open-actor") {
    const a = id ? globalThis.game?.actors?.get?.(id) : null;
    if (a && (isGM || a.visible !== false)) a.sheet?.render(true);
    return true;
  }
  if (act === "cm-ev-open-uuid") {
    const uuid = String(btn?.dataset?.uuid || "").trim();
    if (!uuid) return true;
    const doc = await globalThis.fromUuid?.(uuid);
    if (!doc) {
      globalThis.ui?.notifications?.warn?.("Привязанный документ не найден в мире.");
      return true;
    }
    const allowed = isGM || doc.visible !== false || doc.testUserPermission?.(globalThis.game?.user, "OBSERVER");
    if (!allowed) {
      globalThis.ui?.notifications?.warn?.("Нет доступа к этому документу.");
      return true;
    }
    doc.sheet?.render?.(true);
    return true;
  }

  // ── Публикации в чат и интерактивные действия Свиты (доступны игрокам и ГМу) ──
  const curState = getProtectorateState();
  const curCm = curState.campaign;
  const curDef = getCampaignModeDef(curCm.mode);

  const openMemberEdit = (member) => {
    if (!isGM || !member) return;
    openRetinueMemberDialog(member, curCm.retinue.members, curDef, vals =>
      mutateCampaign(cm => {
        const tgt = cm.retinue.members.find(x => x.id === member.id);
        if (!tgt) return;
        const ringChanged = Boolean(vals.ring && tgt.ring !== vals.ring);
        Object.assign(tgt, vals);
        if (ringChanged) { tgt.posX = null; tgt.posY = null; }
      }, render)
    );
  };

  if (act === "cm-ret-sel") {
    const wasSelected = Boolean(id && id !== "__superior__" && D.cmRetSel === id);
    D.cmRetSel = id;
    render();
    if (wasSelected) {
      const m = curCm.retinue.members.find(x => x.id === id);
      if (m) openRetinueActionsDialog(m, curDef, { isGM, onEdit: openMemberEdit });
    }
    return true;
  }
  if (act === "cm-ret-actions") {
    const m = curCm.retinue.members.find(x => x.id === id);
    if (m) openRetinueActionsDialog(m, curDef, { isGM, onEdit: openMemberEdit });
    return true;
  }
  if (act === "cm-ret-assist") {
    const m = curCm.retinue.members.find(x => x.id === id);
    if (m) await rollRetinueAssistCheck(m, curDef);
    return true;
  }
  if (act === "cm-ret-downtime") {
    const m = curCm.retinue.members.find(x => x.id === id);
    if (m) openRetinueDowntime(m);
    return true;
  }

  if (act === "cm-ret-chat") {
    const m = curCm.retinue.members.find(x => x.id === id);
    if (!m) return true;
    const disp = resolveRetinueMemberDisplay(m);
    const lines = [
      m.role ? `Роль: ${m.role}` : "",
      m.zone ? `Зона ответственности: ${m.zone}` : "",
      curDef.retinueBadge === "stealth" ? `Скрытность: Планета ${m.planetStealth}% · Сектор ${m.sectorStealth}%${m.coverIdentity ? ` (Легенда: ${m.coverIdentity})` : ""}` : "",
      m.note || ""
    ].filter(Boolean).join("\n");
    await postCampaignCard({ title: disp.name, subtitle: `${curDef.tabLabel} · Свита`, body: lines, accent: curDef.accent });
    return true;
  }
  if (act === "cm-camp-chat") {
    const c = curCm.warfront.campaigns.find(x => x.id === id);
    if (!c) return true;
    const stLbl = CAMPAIGN_STATUSES[c.status]?.label || c.status;
    const lines = [
      `Статус: ${stLbl} (${c.progress > 0 ? "+" : ""}${c.progress}%)`,
      c.summary || "",
      c.victoryReasons?.length ? `Факторы побед:\n• ${c.victoryReasons.join("\n• ")}` : "",
      c.defeatReasons?.length ? `Причины поражений:\n• ${c.defeatReasons.join("\n• ")}` : ""
    ].filter(Boolean).join("\n\n");
    await postCampaignCard({ title: c.name, subtitle: `${curDef.tabLabel} · Сводка фронта`, body: lines, accent: curDef.accent });
    return true;
  }
  if (act === "cm-enemy-chat") {
    const e = curCm.warfront.enemies.find(x => x.id === id);
    if (!e) return true;
    const th = THREAT_LEVELS[e.threat]?.label || "";
    const lines = [
      [e.faction, e.strength, th].filter(Boolean).join(" · "),
      e.desc || "",
      e.tactics ? `Тактика: ${e.tactics}` : "",
      e.weaknesses ? `Уязвимости: ${e.weaknesses}` : ""
    ].filter(Boolean).join("\n\n");
    await postCampaignCard({ title: `Разведка: ${e.name}`, subtitle: curDef.tabLabel, body: lines, accent: curDef.accent });
    return true;
  }
  if (act === "cm-case-chat") {
    const c = curCm.inquisition.cases.find(x => x.id === id);
    if (!c) return true;
    const stLbl = CASE_STATUSES[c.status]?.label || c.status;
    const lines = [
      `Статус: ${stLbl}${c.planetName ? ` · ${c.planetName}` : ""}`,
      c.summary || "",
      c.clues ? `Зацепки: ${c.clues}` : ""
    ].filter(Boolean).join("\n\n");
    await postCampaignCard({ title: c.title, subtitle: `${curCm.profile.subChoice || curDef.tabLabel} · Дело`, body: lines, accent: curDef.accent });
    return true;
  }
  if (act === "cm-note-chat") {
    const n = curCm.inquisition.notes.find(x => x.id === id);
    if (!n || (n.gmOnly && !isGM)) return true;
    const tLbl = NOTE_TAGS[n.tag]?.label || "Заметка";
    await postCampaignCard({ title: `[${tLbl}] ${n.title}`, subtitle: n.author || curDef.tabLabel, body: n.body, accent: curDef.accent });
    return true;
  }

  if (!isGM) {
    ui.notifications?.warn("Редактировать Штаб Кампании может только Мастер.");
    return true;
  }

  // ── Переключение режима и загрузка стартового шаблона ──
  if (act === "cm-set-mode") {
    const mode = btn.dataset.mode;
    if (!CAMPAIGN_MODES[mode]) return true;
    D.cmStage = "";
    D.protTab = "";
    D.cmRetSel = "";
    await mutateCampaign((cm, full) => {
      full.campaign = switchCampaignMode(cm, mode);
    }, render);
    ui.notifications?.info(`Активный режим: «${getCampaignModeDef(mode).label}».`);
    return true;
  }

  if (act === "cm-load-preset") {
    const modeDef = getCampaignModeDef(curCm.mode);
    const ok = await WhDialog.confirm({
      title: `Загрузить стартовый шаблон «${modeDef.tabLabel}»?`,
      content: `<p>Будет загружен тематический пример свиты, логистики, кампаний/дел и разведки для режима <b>${esc(modeDef.label)}</b> (данные остальных режимов и миры Протектората сохранятся без изменений).</p>`
    });
    if (!ok) return true;
    await mutateCampaign((cm, full) => {
      const preservedVault = { ...(cm.modeVault || {}) };
      const preset = buildCampaignPreset(cm.mode, rid);
      preservedVault[cm.mode] = {
        profile: structuredClone(preset.profile),
        retinue: structuredClone(preset.retinue),
        warfront: structuredClone(preset.warfront),
        inquisition: structuredClone(preset.inquisition)
      };
      full.campaign = { ...preset, modeVault: preservedVault };
    }, render);
    D.cmRetSel = "";
    ui.notifications?.info(`Шаблон «${modeDef.tabLabel}» загружен.`);
    return true;
  }

  // ── Профиль и эмблема ──
  if (act === "cm-profile-edit") {
    openCampaignProfileDialog(curCm, vals => mutateCampaign(cm => { Object.assign(cm.profile, vals); }, render));
    return true;
  }
  if (act === "cm-crest") {
    const FP = globalThis.foundry?.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
    if (!FP) return true;
    new FP({
      type: "image",
      current: curCm.profile.crest || "",
      callback: p => mutateCampaign(cm => { cm.profile.crest = p; }, render)
    }).render(true);
    return true;
  }
  if (act === "cm-power-delta") {
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => { cm.profile.powerRating = clamp((cm.profile.powerRating || 0) + d, 0, 200); }, render);
    return true;
  }
  if (act === "cm-spoils-delta") {
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => { cm.profile.spoils = Math.max(0, (cm.profile.spoils || 0) + d); }, render);
    return true;
  }

  // ── Свита (участники, покровитель, импорт игроков, быстрые счётчики) ──
  if (act === "cm-sup-toggle") {
    await mutateCampaign(cm => { cm.retinue.showSuperior = !cm.retinue.showSuperior; }, render);
    return true;
  }
  if (act === "cm-sup-edit") {
    openSuperiorDialog(curCm.retinue.superior, curDef, vals =>
      mutateCampaign(cm => { cm.retinue.showSuperior = true; Object.assign(cm.retinue.superior, vals); }, render)
    );
    return true;
  }
  if (act === "cm-ret-add") {
    openRetinueMemberDialog(null, curCm.retinue.members, curDef, vals =>
      mutateCampaign(cm => {
        const created = { id: rid(), ...vals };
        cm.retinue.members.push(created);
        D.cmRetSel = created.id;
      }, render)
    );
    return true;
  }
  if (act === "cm-ret-edit") {
    const m = curCm.retinue.members.find(x => x.id === id);
    if (!m) return true;
    openRetinueMemberDialog(m, curCm.retinue.members, curDef, vals =>
      mutateCampaign(cm => {
        const tgt = cm.retinue.members.find(x => x.id === id);
        if (!tgt) return;
        const ringChanged = Boolean(vals.ring && tgt.ring !== vals.ring);
        Object.assign(tgt, vals);
        if (ringChanged) { tgt.posX = null; tgt.posY = null; }
      }, render)
    );
    return true;
  }
  if (act === "cm-ret-reset-one") {
    await mutateCampaign(cm => {
      const tgt = cm.retinue.members.find(x => x.id === id);
      if (!tgt) return false;
      tgt.posX = null;
      tgt.posY = null;
    }, render);
    return true;
  }
  if (act === "cm-ret-reset-pos") {
    await mutateCampaign(cm => {
      for (const m of cm.retinue.members) {
        m.posX = null;
        m.posY = null;
      }
    }, render);
    ui.notifications?.info("Расстановка профилей Свиты возвращена на стандартные орбиты.");
    return true;
  }
  if (act === "cm-ret-del") {
    await mutateCampaign(cm => {
      cm.retinue.members = cm.retinue.members.filter(x => x.id !== id);
      if (D.cmRetSel === id) D.cmRetSel = "";
    }, render);
    return true;
  }
  if (act === "cm-ret-import-pcs") {
    const pcs = (globalThis.game?.actors?.filter?.(a => a.type === "character" && a.hasPlayerOwner) || []);
    if (!pcs.length) {
      ui.notifications?.warn("В мире не найдено персонажей, принадлежащих игрокам.");
      return true;
    }
    let added = 0;
    await mutateCampaign(cm => {
      const existing = new Set(cm.retinue.members.map(m => m.actorId).filter(Boolean));
      const hasCenter = cm.retinue.members.some(m => m.ring === "center");
      pcs.forEach((a, idx) => {
        if (existing.has(a.id)) return;
        const role = a.system?.archetype || a.system?.elite || (curDef.terms?.roles?.[idx + 1] || "Участник");
        cm.retinue.members.push({
          id: rid(),
          name: a.name,
          title: a.system?.elite || "",
          role,
          zone: "",
          ring: (!hasCenter && idx === 0) ? "center" : "inner",
          parentId: "",
          actorId: a.id,
          img: "",
          status: "active",
          strength: 1, maxStrength: 1, loyalty: 85,
          planetStealth: cm.inquisition.groupPlanetStealth,
          sectorStealth: cm.inquisition.groupSectorStealth,
          coverIdentity: "", note: "", gmNote: ""
        });
        added++;
      });
    }, render);
    ui.notifications?.info(added ? `В Свиту добавлено персонажей игроков: ${added}.` : "Все персонажи игроков уже в Свите.");
    return true;
  }
  if (act === "cm-ret-stealth") {
    const scope = btn.dataset.scope === "sector" ? "sectorStealth" : "planetStealth";
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => {
      const m = cm.retinue.members.find(x => x.id === id);
      if (m) m[scope] = clamp((m[scope] ?? 80) + d, 0, 100);
    }, render);
    return true;
  }
  if (act === "cm-ret-cover") {
    const m = curCm.retinue.members.find(x => x.id === id);
    if (!m) return true;
    openCoverIdentityDialog(m, ({ cover, boost }) =>
      mutateCampaign(cm => {
        const tgt = cm.retinue.members.find(x => x.id === id);
        if (!tgt) return;
        tgt.coverIdentity = cover;
        if (boost) {
          tgt.planetStealth = clamp((tgt.planetStealth ?? 80) + 15, 0, 100);
          cm.inquisition.stealthLog.unshift({
            id: rid(), at: Date.now(), scope: `${tgt.name} (Планета)`, delta: 15,
            reason: `Новая легенда: ${cover || "обновлены документы"}`
          });
        }
      }, render)
    );
    return true;
  }
  if (act === "cm-ret-strength") {
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => {
      const m = cm.retinue.members.find(x => x.id === id);
      if (m) m.strength = clamp((m.strength ?? 1) + d, 0, Math.max(1, m.maxStrength || 1));
    }, render);
    return true;
  }
  if (act === "cm-ret-loyalty") {
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => {
      const m = cm.retinue.members.find(x => x.id === id);
      if (m) m.loyalty = clamp((m.loyalty ?? 75) + d, 0, 100);
    }, render);
    return true;
  }

  // ── Групповая скрытность и инциденты ──
  if (act === "cm-grp-stealth") {
    const isSec = btn.dataset.scope === "sector";
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => {
      const key = isSec ? "groupSectorStealth" : "groupPlanetStealth";
      cm.inquisition[key] = clamp((cm.inquisition[key] ?? 80) + d, 0, 100);
    }, render);
    return true;
  }
  if (act === "cm-stealth-incident") {
    openStealthIncidentDialog(curCm.retinue.members, ({ target, delta, reason }) =>
      mutateCampaign(cm => {
        let scopeLbl = "Группа · Планета";
        if (target === "group:planet") {
          cm.inquisition.groupPlanetStealth = clamp((cm.inquisition.groupPlanetStealth ?? 80) + delta, 0, 100);
        } else if (target === "group:sector") {
          scopeLbl = "Группа · Сектор";
          cm.inquisition.groupSectorStealth = clamp((cm.inquisition.groupSectorStealth ?? 90) + delta, 0, 100);
        } else if (target.startsWith("m:")) {
          const [, mid, sc] = target.split(":");
          const m = cm.retinue.members.find(x => x.id === mid);
          if (m) {
            const k = sc === "sector" ? "sectorStealth" : "planetStealth";
            m[k] = clamp((m[k] ?? 80) + delta, 0, 100);
            scopeLbl = `${m.name} · ${sc === "sector" ? "Сектор" : "Планета"}`;
          }
        }
        cm.inquisition.stealthLog.unshift({ id: rid(), at: Date.now(), scope: scopeLbl, delta, reason });
      }, render)
    );
    return true;
  }

  // ── Фронт: Кампании, Логистика, Подразделения, Операции, Противники ──
  if (act === "cm-camp-add") {
    openCampaignDialog(null, vals => mutateCampaign(cm => { cm.warfront.campaigns.push({ id: rid(), ...vals }); }, render));
    return true;
  }
  if (act === "cm-camp-edit") {
    const c = curCm.warfront.campaigns.find(x => x.id === id);
    if (!c) return true;
    openCampaignDialog(c, vals => mutateCampaign(cm => {
      const t = cm.warfront.campaigns.find(x => x.id === id);
      if (t) Object.assign(t, vals);
    }, render));
    return true;
  }
  if (act === "cm-camp-del") {
    await mutateCampaign(cm => { cm.warfront.campaigns = cm.warfront.campaigns.filter(x => x.id !== id); }, render);
    return true;
  }
  if (act === "cm-camp-prog") {
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => {
      const t = cm.warfront.campaigns.find(x => x.id === id);
      if (!t) return;
      t.progress = clamp((t.progress || 0) + d, -100, 100);
      if (t.progress >= 90) t.status = "victory";
      else if (t.progress <= -90) t.status = "defeat";
    }, render);
    return true;
  }
  if (act === "cm-log-delta") {
    const k = btn.dataset.key;
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => {
      const cur = cm.warfront.logistics[k] || { value: 75, trend: 0, note: "" };
      cur.value = clamp((cur.value ?? 75) + d, 0, 100);
      cm.warfront.logistics[k] = cur;
    }, render);
    return true;
  }
  if (act === "cm-log-edit") {
    openLogisticsDialog(curCm.warfront, curDef, nextLog =>
      mutateCampaign(cm => { Object.assign(cm.warfront.logistics, nextLog); }, render)
    );
    return true;
  }
  if (act === "cm-unit-add") {
    openUnitDialog(null, curCm.warfront.units, vals => mutateCampaign(cm => { cm.warfront.units.push({ id: rid(), ...vals }); }, render));
    return true;
  }
  if (act === "cm-unit-edit") {
    const u = curCm.warfront.units.find(x => x.id === id);
    if (!u) return true;
    openUnitDialog(u, curCm.warfront.units, vals => mutateCampaign(cm => {
      const t = cm.warfront.units.find(x => x.id === id);
      if (t) Object.assign(t, vals);
    }, render));
    return true;
  }
  if (act === "cm-unit-del") {
    await mutateCampaign(cm => { cm.warfront.units = cm.warfront.units.filter(x => x.id !== id); }, render);
    return true;
  }
  if (act === "cm-unit-str") {
    const d = Number(btn.dataset.d) || 0;
    await mutateCampaign(cm => {
      const u = cm.warfront.units.find(x => x.id === id);
      if (u) u.strength = clamp((u.strength || 0) + d, 0, Math.max(1, u.maxStrength || 1));
    }, render);
    return true;
  }
  if (act === "cm-op-add") {
    openOperationDialog(null, curCm.warfront.campaigns, curCm.warfront.units, vals =>
      mutateCampaign(cm => { cm.warfront.operations.push({ id: rid(), ...vals }); }, render)
    );
    return true;
  }
  if (act === "cm-op-edit") {
    const o = curCm.warfront.operations.find(x => x.id === id);
    if (!o) return true;
    openOperationDialog(o, curCm.warfront.campaigns, curCm.warfront.units, vals => mutateCampaign(cm => {
      const t = cm.warfront.operations.find(x => x.id === id);
      if (t) Object.assign(t, vals);
    }, render));
    return true;
  }
  if (act === "cm-op-del") {
    await mutateCampaign(cm => { cm.warfront.operations = cm.warfront.operations.filter(x => x.id !== id); }, render);
    return true;
  }
  if (act === "cm-enemy-add") {
    openEnemyDialog(null, vals => mutateCampaign(cm => { cm.warfront.enemies.push({ id: rid(), ...vals }); }, render));
    return true;
  }
  if (act === "cm-enemy-edit") {
    const e = curCm.warfront.enemies.find(x => x.id === id);
    if (!e) return true;
    openEnemyDialog(e, vals => mutateCampaign(cm => {
      const t = cm.warfront.enemies.find(x => x.id === id);
      if (t) Object.assign(t, vals);
    }, render));
    return true;
  }
  if (act === "cm-enemy-del") {
    await mutateCampaign(cm => { cm.warfront.enemies = cm.warfront.enemies.filter(x => x.id !== id); }, render);
    return true;
  }

  // ── Инквизиция / Арлекины / Ковен: Дела и Заметки ──
  if (act === "cm-case-add") {
    openCaseDialog(null, curCm.retinue.members, vals => mutateCampaign(cm => {
      if (vals.isMain || !cm.inquisition.cases.length) {
        for (const c of cm.inquisition.cases) c.isMain = false;
        vals.isMain = true;
      }
      cm.inquisition.cases.unshift({ id: rid(), ...vals });
      if (vals.isMain) setMainCase(cm, cm.inquisition.cases[0]);
    }, render));
    return true;
  }
  if (act === "cm-case-edit") {
    const c = curCm.inquisition.cases.find(x => x.id === id);
    if (!c) return true;
    openCaseDialog(c, curCm.retinue.members, vals => mutateCampaign(cm => {
      const t = cm.inquisition.cases.find(x => x.id === id);
      if (!t) return false;
      const wasMain = t.isMain;
      Object.assign(t, vals);
      if (t.isMain) setMainCase(cm, t);
      else if (wasMain) setMainCase(cm, cm.inquisition.cases.find(x => x.id !== id));
    }, render));
    return true;
  }
  if (act === "cm-case-main") {
    await mutateCampaign(cm => {
      const main = cm.inquisition.cases.find(c => c.id === id);
      if (main) setMainCase(cm, main);
    }, render);
    return true;
  }
  if (act === "cm-case-del") {
    await mutateCampaign(cm => {
      const wasMain = cm.inquisition.cases.some(x => x.id === id && x.isMain);
      cm.inquisition.cases = cm.inquisition.cases.filter(x => x.id !== id);
      if (wasMain) setMainCase(cm, cm.inquisition.cases[0]);
    }, render);
    return true;
  }
  if (act === "cm-note-add") {
    openNoteDialog(null, curCm.inquisition.cases, vals => mutateCampaign(cm => {
      cm.inquisition.notes.unshift({ id: rid(), ...vals });
    }, render));
    return true;
  }
  if (act === "cm-note-edit") {
    const n = curCm.inquisition.notes.find(x => x.id === id);
    if (!n) return true;
    openNoteDialog(n, curCm.inquisition.cases, vals => mutateCampaign(cm => {
      const t = cm.inquisition.notes.find(x => x.id === id);
      if (t) Object.assign(t, vals);
    }, render));
    return true;
  }
  if (act === "cm-note-del") {
    await mutateCampaign(cm => { cm.inquisition.notes = cm.inquisition.notes.filter(x => x.id !== id); }, render);
    return true;
  }

  if (act === "cm-stealth-combat") {
    const res = await openCombatStealthDialog();
    if (!res) return true;
    if (!res.planetDelta && !res.sectorDelta) {
      globalThis.ui?.notifications?.info?.("Бой прошёл без засвета — скрытность не изменилась.");
      return true;
    }
    const reason = res.note ? `${res.note} (${res.summary})` : res.summary;
    await applyCampaignStealthDelta(res.planetDelta, reason, {
      scope: "planet",
      sectorDelta: res.sectorDelta,
      postChat: true
    });
    render?.();
    return true;
  }

  // ── Мост Фронт ↔ Штаб Битв (Battle HQ) ──
  if (act === "cm-bhq-push") {
    await syncCampaignUnitsToBattleHQ(curCm.warfront.units, curDef, { openHQ: true });
    return true;
  }
  if (act === "cm-bhq-pull") {
    const res = pullBattleCasualtiesToCampaign(curCm.warfront.units);
    if (!res.ok) return true;
    if (!res.updatedCount) {
      globalThis.ui?.notifications?.info?.("В Штабе Битв не найдено формирований, совпадающих с подразделениями фронта.");
      return true;
    }
    await mutateCampaign(cm => { cm.warfront.units = res.units; }, render);
    globalThis.ui?.notifications?.info?.(`Потери из Штаба Битв перенесены (${res.updatedCount} подразд.).`);
    if (res.reportLines.length) {
      await postCampaignCard({
        title: "Сводка потерь из Штаба Битв",
        subtitle: curDef.tabLabel,
        body: res.reportLines.join("\n"),
        accent: curDef.accent
      });
    }
    return true;
  }

  // ── Доска улик и связей (Инквизиция / Арлекины / Ковен) ──
  if (act === "cm-ev-add" || act === "cm-ev-edit") {
    const caseId = btn.dataset.case || "";
    const targetCase = curCm.inquisition.cases.find(c => c.id === caseId);
    if (!targetCase) return true;
    const existing = act === "cm-ev-edit" ? (targetCase.evidence || []).find(e => e.id === id) : null;
    if (act === "cm-ev-edit" && !existing) return true;
    const saved = await openEvidenceDialog(targetCase, existing, targetCase.evidence || []);
    if (!saved) return true;
    await mutateCampaign(cm => {
      const c = cm.inquisition.cases.find(x => x.id === caseId);
      if (!c) return;
      if (!Array.isArray(c.evidence)) c.evidence = [];
      const idx = c.evidence.findIndex(e => e.id === saved.id);
      if (existing && idx < 0) {
        ui.notifications?.warn("Улика уже удалена. Изменения не записаны.");
        return false;
      }
      const next = idx >= 0 ? c.evidence[idx] : { id: saved.id, linkedIds: [] };
      for (const [key, value] of Object.entries(saved)) {
        if (key === "linkedIds" || key === "id" || (existing && existing[key] === value)) continue;
        if (existing && existing[key] !== next[key] && next[key] !== value) {
          ui.notifications?.warn("Улику уже изменили. Повторите правку на свежей версии.");
          return false;
        }
        next[key] = value;
      }
      // Treat threads as undirected. Only apply the differences from the opened form.
      const was = new Set(existing?.linkedIds || []);
      for (const other of targetCase.evidence || []) if (other.linkedIds?.includes(saved.id)) was.add(other.id);
      const selected = new Set(saved.linkedIds || []);
      const connected = new Set(next.linkedIds || []);
      for (const other of c.evidence) {
        if (other.id === next.id) continue;
        const reverse = new Set(other.linkedIds || []);
        const linked = selected.has(other.id) !== was.has(other.id)
          ? selected.has(other.id)
          : connected.has(other.id) || reverse.has(next.id);
        if (linked) { connected.add(other.id); reverse.add(next.id); }
        else { connected.delete(other.id); reverse.delete(next.id); }
        other.linkedIds = [...reverse];
      }
      next.linkedIds = [...connected];
      if (idx < 0) c.evidence.push(next);
    }, render);
    return true;
  }
  if (act === "cm-ev-status") {
    const caseId = btn.dataset.case || "";
    await mutateCampaign(cm => {
      const c = cm.inquisition.cases.find(x => x.id === caseId);
      const ev = c?.evidence?.find(e => e.id === id);
      if (ev) ev.status = nextEvidenceStatus(ev.status);
    }, render);
    return true;
  }
  if (act === "cm-ev-del") {
    const caseId = btn.dataset.case || "";
    await mutateCampaign(cm => {
      const c = cm.inquisition.cases.find(x => x.id === caseId);
      if (!c || !Array.isArray(c.evidence)) return;
      c.evidence = c.evidence
        .filter(e => e.id !== id)
        .map(e => ({ ...e, linkedIds: (e.linkedIds || []).filter(tid => tid !== id) }));
    }, render);
    return true;
  }

  return false;
}
