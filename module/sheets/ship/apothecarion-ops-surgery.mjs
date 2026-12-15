// module/sheets/ship/apothecarion-ops-surgery.mjs
// Операционный стол Корабельного Апотекариона: Рубикон Примарис, пересадка, химеризация, прогеноиды, Сус-ан и терапия.

import {
  PROGENOID_KINDS,
  PROGENOID_SOURCES,
  PROGENOID_MATURITY,
  GENE_ORGAN_BY_ID,
  getLineageMeta
} from "../../constants/ship-apothecarion.mjs";
import { SUBRACE_DATA } from "../../constants/races.mjs";
import {
  getApothecarionConfig,
  inspectShipApothecarion,
  resolveChiefApothecary,
  normalizeApothecarionState,
  pushApothecarionLog,
  resolveChimericVaultPartners,
  addVaultBatch,
  consumeVaultUnits,
  evaluateRubiconOperation,
  evaluateProgenoidExtraction
} from "../../helpers/ship-apothecarion.mjs";
import { betcherSpitData } from "../../helpers/physiology.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { SGN, withApoLock, persistApoState, postApoChat, lineageSelectOptions } from "./apothecarion-ops-shared.mjs";

async function resolvePatientActor(sheet) {
  const uuid = String(sheet.actor.system?.apothecarion?.patientUuid || "").trim();
  if (!uuid) return null;
  let doc = null;
  try { doc = await fromUuid(uuid); } catch (_e) {}
  return doc?.actor ?? doc ?? null;
}

export async function runRubiconPrimaris(sheet) {
  const config = getApothecarionConfig();
  if (!config.shipApothecarionPrimaris) return ui.notifications.warn("Протокол Примарис отключён в настройках DBC.");
  const diag = inspectShipApothecarion(sheet.actor, config);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const patient = await resolvePatientActor(sheet);
  if (!patient) return ui.notifications.warn("Поместите Астартес на Операционный Стол.");
  if (patient.system?.subrace === "primaris") return ui.notifications.info(`${patient.name} уже является Примарис.`);
  const chief = resolveChiefApothecary(sheet.actor);
  const medThr = chief.medInt + diag.medCondMod + chief.toolBonus - 50;
  const flThr  = chief.flAi + diag.flCondMod - 20;

  new Dialog({
    title: `Рубикон Примарис — ${patient.name}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">3 комбинированных теста <b>Medicae−50</b> + <b>For.Lore (Astartes)−20</b> (+ условия ${SGN(diag.medCondMod)}/${SGN(diag.flCondMod)}).
      Провал любого этапа убивает. Успех всех 3 — вознесение в Примарис через клиническую смерть (снимается Чудесным Спасением / Божественной Защитой). Крит. успех всех 3 — без смерти.</div>
      <div class="shx-apo-grid2">
        <label><span>Предел Medicae−50</span><input id="rb-med" type="number" value="${medThr}"/></label>
        <label><span>Предел FL(Astartes)−20</span><input id="rb-fl" type="number" value="${flThr}"/></label>
      </div>
      <label class="shx-apo-chk"><input id="rb-apply" type="checkbox" checked/> <span>При успехе сразу перевести Актора в Примарис (субраса + 3 органа)</span></label>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-bolt"></i>', label: "Начать Рубикон Примарис",
        callback: (html) => withApoLock(sheet.actor, async () => {
          const mT = Number(html.find("#rb-med").val()) || 0;
          const fT = Number(html.find("#rb-fl").val()) || 0;
          const autoApply = html.find("#rb-apply").is(":checked");
          const steps = [];
          const rolls = [];
          for (let i = 0; i < 3; i++) {
            const mr = await (new Roll("1d100")).evaluate();
            const fr = await (new Roll("1d100")).evaluate();
            rolls.push(mr, fr);
            steps.push({
              medRoll: mr.total, medThreshold: mT, medUnnatural: chief.unnaturalInt || 0,
              flRoll: fr.total, flThreshold: fT, flUnnatural: chief.unnaturalInt || 0
            });
          }
          const ev = evaluateRubiconOperation(steps);
          const lines = ev.results.map(r =>
            `Этап ${r.stage}: Medicae <b>${r.med.success ? "✓" : "✗"}</b> (${steps[r.stage - 1].medRoll}/${mT}) · FL <b>${r.fl.success ? "✓" : "✗"}</b> (${steps[r.stage - 1].flRoll}/${fT})`
          );
          let outcome = "";
          let tone = "bad";
          if (ev.outcome === "primarisClean") {
            tone = "ok";
            outcome = `ТРИУМФ! ${patient.name} перешёл Рубикон Примарис на чистом критическом успехе без клинической смерти!`;
          } else if (ev.outcome === "primarisNeedsMiracle") {
            tone = "ok";
            outcome = `УСПЕХ С КЛИНИЧЕСКОЙ СМЕРТЬЮ: ${patient.name} перешёл Рубикон Примарис! Требуется Чудесное Спасение / Божественная Защита (1 ОС/ОБ), чтобы вернуть его к жизни.`;
          } else {
            outcome = `СМЕРТЬ НА СТОЛЕ: ${patient.name} не пережил Рубикон Примарис.`;
          }
          if (ev.allPass && autoApply) {
            if (patient.isOwner) {
              await patient.update({ "system.subrace": "primaris" });
              const existing = new Set(patient.items.map(i => String(i.name || "").toLowerCase()));
              const toCreate = (SUBRACE_DATA.primaris?.traits || [])
                .filter(t => !existing.has(t.name.toLowerCase()))
                .map(t => ({
                  name: t.name, type: "trait",
                  system: { benefit: t.benefit || "", hasRating: false, effects: t.effects || {}, source: "Примарис (Рубикон)" }
                }));
              if (toCreate.length) await patient.createEmbeddedDocuments("Item", toCreate);
            } else {
              outcome += " (⚠ Нет прав на лист пациента — ГМ должен перевести в Примарис вручную.)";
              ui.notifications.warn(`Нет прав на изменение листа ${patient.name} — попросите ГМа применить Рубикон Примарис.`);
            }
          }
          const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const logged = pushApothecarionLog(cur, { kind: "rubicon", tone, title: `Рубикон Примарис: ${patient.name}`, text: outcome });
          await persistApoState(sheet, logged);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — Рубикон Примарис (${patient.name})`,
            lines, outcome, tone, rolls
          });
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }, { width: 470 }).render(true);
}

export async function openRestoreOrganDialog(sheet) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const patient = await resolvePatientActor(sheet);
  if (!patient) return ui.notifications.warn("Поместите Астартес на Операционный Стол.");
  const lost = Array.isArray(patient.system?.geneSeed?.lost) ? patient.system.geneSeed.lost : [];
  if (!lost.length) return ui.notifications.info(`У ${patient.name} нет утраченных органов Геносемени.`);
  const chief = resolveChiefApothecary(sheet.actor);
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const donors = state.vault.filter(b => b.kind === "singleOrgan" || b.kind === "organSet");
  const orgOpts = lost.map(id => `<option value="${esc(id)}">${esc(GENE_ORGAN_BY_ID[id]?.name || id)}</option>`).join("");
  const donorOpts = [`<option value="">— без списания со склада —</option>`]
    .concat(donors.map(b => `<option value="${esc(b.id)}">${esc(getLineageMeta(b.lineage).label)} · ${esc(b.organId ? (GENE_ORGAN_BY_ID[b.organId]?.name || b.organId) : "Комплект")} ×${b.qty}</option>`)).join("");
  const baseThr = chief.medInt + diag.medCondMod + chief.toolBonus - 10;

  new Dialog({
    title: `Восстановление органа — ${patient.name}`,
    content: `<div class="shx-apo-dlg">
      <label><span>Утраченный орган пациента</span><select id="ro-org">${orgOpts}</select></label>
      <label><span>Донорский орган / комплект из Свода</span><select id="ro-batch">${donorOpts}</select></label>
      <label><span>Предел Medicae (с условиями ${SGN(diag.medCondMod)})</span><input id="ro-thr" type="number" value="${baseThr}"/></label>
    </div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-heart-pulse"></i>', label: "Пересадить орган",
        callback: (html) => withApoLock(sheet.actor, async () => {
          const organId = String(html.find("#ro-org").val() || "");
          const batchId = String(html.find("#ro-batch").val() || "");
          const thr = Number(html.find("#ro-thr").val()) || 0;
          const roll = await (new Roll("1d100")).evaluate();
          const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
          const orgName = GENE_ORGAN_BY_ID[organId]?.name || organId;
          let outcome = "";
          if (test.success) {
            const freshLost = Array.isArray(patient.system?.geneSeed?.lost) ? patient.system.geneSeed.lost : [];
            const nextLost = freshLost.filter(x => x !== organId);
            if (patient.isOwner) {
              await patient.update({ "system.geneSeed.lost": nextLost });
              if (organId === "betcher" && !patient.items.some(i => i.getFlag("warhammer-dbc", "geneOrgan") === "betcher")) {
                await patient.createEmbeddedDocuments("Item", [betcherSpitData()]);
              }
              outcome = `Успех (${test.deg} усп.): орган «${orgName}» успешно пересажен и функционирует!`;
            } else {
              outcome = `Успех (${test.deg} усп.): орган «${orgName}» пересажен (⚠ нет прав на лист пациента — ГМ должен снять утрату вручную).`;
              ui.notifications.warn(`Нет прав на редактирование ${patient.name} — ГМ должен обновить утраченные органы вручную.`);
            }
          } else {
            outcome = `Провал (${test.deg} пров.): трансплантация «${orgName}» не прижилась (орган утрачен).`;
          }
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          if (batchId) cur = consumeVaultUnits(cur, batchId, 1).state;
          cur = pushApothecarionLog(cur, { kind: "surgery", tone: test.success ? "ok" : "bad", title: `Пересадка: ${patient.name}`, text: outcome });
          await persistApoState(sheet, cur);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — Пересадка органа (${patient.name})`,
            subtitle: orgName,
            lines: [`Medicae: <b>${roll.total}</b> / предел <b>${thr}</b>`],
            outcome, tone: test.success ? "ok" : "bad", rolls: [roll]
          });
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }).render(true);
}

export async function openChimericGraftDialog(sheet) {
  const config = getApothecarionConfig();
  if (!config.shipApothecarionHeresy) return ui.notifications.warn("Запретные методы и химеризация отключены в настройках DBC.");
  const diag = inspectShipApothecarion(sheet.actor, config);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const patient = await resolvePatientActor(sheet);
  if (!patient) return ui.notifications.warn("Поместите Астартес на Операционный Стол.");
  const chief = resolveChiefApothecary(sheet.actor);
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const pLeg = String(patient.system?.geneSeed?.legion || "").trim();
  const pChap = String(patient.system?.geneSeed?.chapter || "").trim();
  const patientLineage = pLeg ? (pChap ? `${pLeg}:${pChap}` : pLeg) : "";
  const foreignBatches = resolveChimericVaultPartners(state.vault, patientLineage, { kinds: ["progenoid", "organSet", "singleOrgan"] });
  const donorOpts = [`<option value="">— свободный донор (режим ГМа) —</option>`]
    .concat(foreignBatches.map(b => `<option value="${esc(b.id)}" data-lineage="${esc(b.lineage)}">${esc(getLineageMeta(b.lineage).label)} · ${esc(PROGENOID_KINDS[b.kind]?.short || b.kind)} ×${b.qty}</option>`)).join("");
  const defDonor = patientLineage === "VIII" ? "XIII" : "VIII";
  const baseThr = chief.medInt + diag.medCondMod + chief.toolBonus - 10;

  new Dialog({
    title: `Химерная подсадка органа — ${patient.name}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">Вживление органа <b>чужого</b> легиона («Сшитый Брат» / Консорциум / Ересь): успех даёт химерную черту донора и +1d5 Порчи; провал — образец сгорает, пациенту +1d10 Порчи.</div>
      ${!foreignBatches.length ? `<div class="shx-apo-warn">В Генном Своде сейчас нет образцов других легионов (отличных от линии пациента) — выберите свободного донора ниже или добавьте чужое геносемя в Свод.</div>` : ""}
      <label><span>Образец чужого легиона из Свода</span><select id="cg-batch">${donorOpts}</select></label>
      <label><span>Линия донора (если без списания)</span><select id="cg-lin">${lineageSelectOptions(defDonor)}</select></label>
      <label><span>Предел Medicae−10 + условия</span><input id="cg-thr" type="number" value="${baseThr}"/></label>
    </div>`,
    render: (html) => {
      const sync = () => {
        const $sel = html.find("#cg-batch option:selected");
        const bId = String(html.find("#cg-batch").val() || "");
        const bLin = String($sel.data("lineage") || "");
        const $lin = html.find("#cg-lin");
        if (bId && bLin) {
          $lin.val(bLin).prop("disabled", true);
        } else {
          $lin.prop("disabled", false);
          $lin.find("option").each((_, opt) => {
            opt.disabled = Boolean(patientLineage && opt.value === patientLineage);
          });
          if (patientLineage && String($lin.val() || "") === patientLineage) $lin.val(defDonor);
        }
      };
      html.find("#cg-batch").on("change", sync);
      sync();
    },
    buttons: {
      ok: {
        icon: '<i class="fas fa-biohazard"></i>', label: "Вживить химерный орган",
        callback: (html) => withApoLock(sheet.actor, async () => {
          const batchId = String(html.find("#cg-batch").val() || "");
          let lineage = String(html.find("#cg-lin").val() || defDonor);
          const pre = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          if (batchId) {
            const b = pre.vault.find(x => x.id === batchId);
            if (!b) { ui.notifications.warn("Выбранная партия не найдена в Своде."); return false; }
            if (patientLineage && b.lineage === patientLineage) {
              ui.notifications.warn("Химерная подсадка требует геносемя другого легиона (отличного от линии пациента).");
              return false;
            }
            lineage = b.lineage;
          } else if (patientLineage && lineage === patientLineage) {
            ui.notifications.warn("Химерная подсадка требует донора другого легиона.");
            return false;
          }
          const thr = Number(html.find("#cg-thr").val()) || 0;
          const roll = await (new Roll("1d100")).evaluate();
          const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
          const corRoll = await (new Roll(test.success ? "1d5" : "1d10")).evaluate();
          const meta = getLineageMeta(lineage);
          let ownerWarn = "";
          if (patient.isOwner) {
            const nextCor = (Number(patient.system?.corruption?.value) || 0) + corRoll.total;
            await patient.update({ "system.corruption.value": nextCor });
            if (test.success) {
              await patient.createEmbeddedDocuments("Item", [{
                name: `Химерный орган (${meta.label})`, type: "trait",
                system: {
                  benefit: `Вживлён в корабельном Апотекарионе: малая физиологическая черта линии ${meta.label} (${meta.chapter ? meta.chapter.geneseed : (meta.legion?.geneseed || "—")}).`,
                  source: "Апотекарион (Химера)"
                }
              }]);
            }
          } else {
            ownerWarn = " (⚠ нет прав на лист пациента — ГМ внесёт Порчу и черту вручную)";
            ui.notifications.warn(`Нет прав на редактирование ${patient.name} — ГМ должен внести изменения вручную.`);
          }
          const outcome = test.success
            ? `Успех! Вживлён химерный орган (${meta.label}); пациент получил +${corRoll.total} Порчи.${ownerWarn}`
            : `Провал! Орган отторгнут и погиб; пациент получил +${corRoll.total} Порчи.${ownerWarn}`;
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          if (batchId) cur = consumeVaultUnits(cur, batchId, 1).state;
          cur = pushApothecarionLog(cur, { kind: "chimera", tone: test.success ? "ok" : "bad", title: `Химерная подсадка: ${patient.name}`, text: outcome });
          await persistApoState(sheet, cur);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — Химерная подсадка (${patient.name})`,
            subtitle: `Донор: ${meta.label}`,
            lines: [`Medicae: <b>${roll.total}</b> / предел <b>${thr}</b>`, `Порча: <b>+${corRoll.total}</b>`],
            outcome, tone: test.success ? "ok" : "bad", rolls: [roll, corRoll]
          });
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }).render(true);
}

export async function openExtractProgenoidDialog(sheet) {
  const diag = inspectShipApothecarion(sheet.actor);
  const patient = await resolvePatientActor(sheet);
  if (!patient) return ui.notifications.warn("Поместите Астартес на Операционный Стол.");
  const chief = resolveChiefApothecary(sheet.actor);
  const legKey = patient.system?.geneSeed?.legion || "";
  const chKey  = patient.system?.geneSeed?.chapter || "";
  const defLin = legKey ? (chKey ? `${legKey}:${chKey}` : legKey) : "unknown";
  const isPrim = patient.system?.subrace === "primaris";
  const srcOpts = Object.values(PROGENOID_SOURCES).map(s => `<option value="${s.key}"${s.key === "legionary" ? " selected" : ""}>${esc(s.label)} (R ${s.rarity})</option>`).join("");
  const matOpts = Object.values(PROGENOID_MATURITY).map(m => `<option value="${m.key}"${m.key === "16-90" ? " selected" : ""}>${esc(m.label)}</option>`).join("");

  new Dialog({
    title: `Извлечение Прогеноида — ${patient.name}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">DoomBC Core (стр. 485): шейный (10 лет) живой — <b>Medicae−30</b>; грудной (5 лет) живой — <b>Medicae−50</b> (вызывает смертельное отторжение за T.b мес.); посмертный — <b>Medicae+0</b>, <b>−10</b> за каждые сутки после смерти.</div>
      <div class="shx-apo-grid2">
        <label><span>Режим извлечения</span>
          <select id="ex-mode">
            <option value="postmortem">Посмертное (+0, −10/сутки)</option>
            <option value="neck">Живой — шейный (−30)</option>
            <option value="chest">Живой — грудной (−50, СМЕРТ. отторжение!)</option>
          </select>
        </label>
        <label><span>Суток после смерти</span><input id="ex-days" type="number" min="0" max="30" value="0"/></label>
      </div>
      <div class="shx-apo-grid2">
        <label><span>Источник (R)</span><select id="ex-src">${srcOpts}</select></label>
        <label><span>Выдержка</span><select id="ex-mat">${matOpts}</select></label>
      </div>
      <div class="shx-apo-grid2">
        <label><span>Чистота</span>
          <select id="ex-pur">
            <option value="exemplar">Эталонное</option>
            <option value="stable" selected>Стабильное</option>
            <option value="degraded">Деградировавшее</option>
            <option value="tainted">Осквернённое</option>
          </select>
        </label>
        <label><span>Доп. мод ГМа</span><input id="ex-mod" type="number" value="0"/></label>
      </div>
    </div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-syringe"></i>', label: "Извлечь в Генный Свод",
        callback: (html) => withApoLock(sheet.actor, async () => {
          const mode = String(html.find("#ex-mode").val() || "postmortem");
          const daysDead = Math.max(0, Number(html.find("#ex-days").val()) || 0);
          const extraMod = Number(html.find("#ex-mod").val()) || 0;
          const roll = await (new Roll("1d100")).evaluate();
          const res = evaluateProgenoidExtraction({
            mode, daysDead, rollVal: roll.total,
            baseMed: chief.medInt,
            facilityMed: diag.operational ? diag.medCondMod : 0,
            toolBonus: chief.toolBonus,
            reductorBonus: chief.reductorBonus,
            extraMod,
            unnatural: chief.unnaturalInt || 0
          });
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          let outcome = "";
          if (res.test.success) {
            const added = addVaultBatch(cur, {
              lineage: defLin,
              kind: "progenoid",
              generation: isPrim ? "primaris" : "firstborn",
              source: String(html.find("#ex-src").val() || "legionary"),
              maturity: String(html.find("#ex-mat").val() || "16-90"),
              purity: String(html.find("#ex-pur").val() || "stable"),
              missingOrgans: Array.isArray(patient.system?.geneSeed?.lost) ? [...patient.system.geneSeed.lost] : [],
              qty: 1,
              note: `Извлечён из ${patient.name} (${mode === "postmortem" ? "посмертно" : mode === "neck" ? "шейный" : "грудной"})`
            });
            cur = added.state;
            outcome = `Успех (${res.test.deg} усп.): прогеноид извлечён и помещён в Генный Свод корабля!${res.chestDestabilize ? " ВНИМАНИЕ: удаление грудного прогеноида при жизни запустило отторжение органов (смерть через T.b мес. без Stuff of Nightmares)!" : ""}`;
          } else {
            outcome = `Провал (${res.test.deg} пров.): прогеноид повреждён и непригоден.${res.dmgFormula ? ` Пациент получает ${res.dmgFormula}!` : ""}`;
          }
          cur = pushApothecarionLog(cur, { kind: "extract", tone: res.test.success ? "ok" : "bad", title: `Извлечение прогеноида: ${patient.name}`, text: outcome });
          await persistApoState(sheet, cur);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — Извлечение Прогеноида (${patient.name})`,
            subtitle: getLineageMeta(defLin).label,
            lines: [`Medicae (${SGN(res.modeMod)}, условия ${SGN(diag.operational ? diag.medCondMod : 0)}, инстр. ${SGN(chief.toolBonus + chief.reductorBonus)}): <b>${roll.total}</b> / предел <b>${res.threshold}</b>`],
            outcome, tone: res.test.success ? "ok" : "bad", rolls: [roll]
          });
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 470 }).render(true);
}

export function runSusanRevive(sheet) {
  return withApoLock(sheet.actor, async () => {
    const diag = inspectShipApothecarion(sheet.actor);
    if (!diag.operational) return ui.notifications.warn("Для вывода из Сус-ан анабиоза нужен исправный Апотекарион.");
    const patient = await resolvePatientActor(sheet);
    if (!patient) return ui.notifications.warn("Поместите Астартес на Операционный Стол.");
    const chief = resolveChiefApothecary(sheet.actor);
    const thr = chief.medInt + diag.medCondMod + chief.toolBonus - 40;
    const roll = await (new Roll("1d100")).evaluate();
    const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
    const hours = Math.max(3, 12 - (test.success ? test.deg : 0));
    const outcome = test.success
      ? `Успех (${test.deg} усп.): ${patient.name} выведен из замедленной анимации за ${hours} ч!`
      : test.critFail
        ? `КРИТИЧЕСКИЙ ПРОВАЛ: ${patient.name} скончался при выводе из анабиоза (стр. 487).`
        : `Провал (${test.deg} пров.): ${patient.name} теряет случайную конечность при выводе из анабиоза (стр. 487).`;
    const cur = pushApothecarionLog(normalizeApothecarionState(sheet.actor.system?.apothecarion), {
      kind: "susan", tone: test.success ? "ok" : "bad", title: `Вывод из Сус-ан: ${patient.name}`, text: outcome
    });
    await persistApoState(sheet, cur);
    await postApoChat(sheet.actor, {
      title: `Апотекарион — Вывод из Сус-ан Мембраны (${patient.name})`,
      lines: [`Medicae−40 + условия (${SGN(diag.medCondMod)}) + инстр. (${SGN(chief.toolBonus)}): <b>${roll.total}</b> / предел <b>${thr}</b>`],
      outcome, tone: test.success ? "ok" : "bad", rolls: [roll]
    });
  });
}

export async function runIntensiveCare(sheet) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const patient = await resolvePatientActor(sheet);
  const chief = resolveChiefApothecary(sheet.actor);
  const baseThr = chief.medInt + diag.medCondMod + chief.toolBonus;
  new Dialog({
    title: `Интенсивная терапия / Болезни / Бионика${patient ? ` — ${patient.name}` : ""}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">Стационарное лечение в ${esc(diag.facility.label)} (${esc(diag.quality.label)}): полный бонус условий <b>${SGN(diag.medCondMod)}</b> + инструменты <b>${SGN(chief.toolBonus)}</b>.</div>
      <div class="shx-apo-grid2">
        <label><span>Предел Medicae</span><input id="ic-thr" type="number" value="${baseThr}"/></label>
        <label><span>Модификатор (болезнь / бионика)</span><input id="ic-mod" type="number" value="0"/></label>
      </div>
      <label><span>Процедура</span><input id="ic-lbl" type="text" value="Лечение болезни / комы / установка бионики"/></label>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-kit-medical"></i>', label: "Провести тест",
        callback: (html) => withApoLock(sheet.actor, async () => {
          const thr = (Number(html.find("#ic-thr").val()) || 0) + (Number(html.find("#ic-mod").val()) || 0);
          const lbl = String(html.find("#ic-lbl").val() || "Процедура").trim();
          const roll = await (new Roll("1d100")).evaluate();
          const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
          const outcome = test.success ? `Успех: ${test.deg} степ. успеха.` : `Провал: ${test.deg} степ. провала.`;
          const cur = pushApothecarionLog(normalizeApothecarionState(sheet.actor.system?.apothecarion), {
            kind: "care", tone: test.success ? "ok" : "warn",
            title: `${lbl}${patient ? ` (${patient.name})` : ""}`, text: outcome
          });
          await persistApoState(sheet, cur);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — ${lbl}`,
            subtitle: patient ? patient.name : "",
            lines: [`Medicae: <b>${roll.total}</b> / предел <b>${thr}</b>`],
            outcome, tone: test.success ? "ok" : "bad", rolls: [roll]
          });
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }).render(true);
}
