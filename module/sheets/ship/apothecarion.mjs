// module/sheets/ship/apothecarion.mjs
// Миксин, Конвейер Вознесения и обработчики событий вкладки «АПОТЕКАРИОН» листа корабля.
import {
  PROGENOID_KINDS,
  PROGENOID_PURITY,
  ASCENSION_PROTOCOLS,
  IMPLANT_OP_BY_ID,
  HYPNO_TARGETS,
  getLineageMeta,
  calcOperationModifiers,
  calcPseudoAstartesSummary
} from "../../constants/ship-apothecarion.mjs";
import {
  getApothecarionConfig,
  inspectShipApothecarion,
  resolveChiefApothecary,
  planAssignChiefApothecary,
  planClearChiefApothecary,
  normalizeApothecarionState,
  pushApothecarionLog,
  removeApothecarionLogEntry,
  resolveChimericVaultPartners,
  validateChimericSpliceSelection,
  addVaultBatch,
  consumeVaultUnits,
  createAspirant,
  screenAspirant,
  applyImplantOperation,
  applyFastProtocol,
  applyHypnoSession,
  buildAstartesActorData
} from "../../helpers/ship-apothecarion.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import {
  withApoLock,
  persistApoState,
  postApoChat,
  lineageSelectOptions,
  openActorPickerDialog,
  openAddVaultDialog,
  runCultivateBatch,
  runCloneProgenoid,
  runAssessBatch,
  runCleanseBatch,
  runMoveBatchToCargo,
  runImportCargoToVault,
  runStasisDegradeTick,
  openAddCohortDialog,
  runCohortCycle,
  graduateCohortBrother,
  openAddFarmDialog,
  runHarvestFarm,
  runRubiconPrimaris,
  openRestoreOrganDialog,
  openChimericGraftDialog,
  openExtractProgenoidDialog,
  runSusanRevive,
  runIntensiveCare
} from "./apothecarion-ops.mjs";

const SGN = (n) => `${n >= 0 ? "+" : ""}${n}`;

// ═══════════════════════════════════════════════════════════════════════════
//  КОНВЕЙЕР ВОЗНЕСЕНИЯ (ИМЕННЫЕ АСПИРАНТЫ)
// ═══════════════════════════════════════════════════════════════════════════

function openAddAspirantDialog(sheet, preset = null) {
  const config = getApothecarionConfig();
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const availProto = Object.values(ASCENSION_PROTOCOLS).filter(p => !p.settingKey || config[p.settingKey]);
  const protoOpts = availProto.map(p => `<option value="${p.key}">${esc(p.label)}</option>`).join("");
  const sets = state.vault.filter(b => b.kind === "organSet" || b.kind === "progenoid");
  const batchOpts = [`<option value="">— без списания со склада —</option>`]
    .concat(sets.map(b => `<option value="${esc(b.id)}" data-lineage="${esc(b.lineage)}" data-sec="${esc(b.secondaryLineage || "")}">${esc(getLineageMeta(b.lineage).label)} · ${esc(PROGENOID_KINDS[b.kind]?.short || b.kind)} (${esc(PROGENOID_PURITY[b.purity]?.label || b.purity)}) ×${b.qty}</option>`)).join("");
  const defName = String(preset?.name || "").trim();
  const defOrigin = String(preset?.origin || "Мир-улей / Дикий мир").trim();

  new Dialog({
    title: "Новый аспирант на вознесение",
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-grid2">
        <label><span>Имя кандидата</span><input id="as-name" type="text" value="${esc(defName)}" placeholder="напр. Кассиан"/></label>
        <label><span>Возраст (лет)</span><input id="as-age" type="number" min="8" max="60" value="11"/></label>
      </div>
      <div class="shx-apo-grid2">
        <label><span>Мир / происхождение</span><input id="as-orig" type="text" value="${esc(defOrigin)}"/></label>
        <label><span>Протокол вознесения</span><select id="as-proto">${protoOpts}</select></label>
      </div>
      <label><span>Комплект органов из Генного Свода (опц.)</span><select id="as-batch">${batchOpts}</select></label>
      <label><span>Линия геносемени</span><select id="as-lin">${lineageSelectOptions("XIII")}</select></label>
      <div id="as-lin-hint" class="shx-apo-note" style="display:none">Линия задаётся выбранным комплектом со склада (для Химерной спайки требуется второе имеющееся геносемя другого легиона).</div>
      ${config.shipApothecarionHeresy ? `
      <label id="as-sec-batch-wrap" style="display:none"><span>Вторая партия другого легиона со склада (Химера)</span><select id="as-sec-batch"></select></label>
      <label id="as-sec-wrap" style="display:none"><span>Вторая линия для Химеры (режим ГМа)</span><select id="as-sec"><option value="">— выберите другой легион —</option>${lineageSelectOptions("")}</select></label>
      <div id="as-chim-info" class="shx-apo-note" style="display:none"></div>
      <div id="as-chim-err" class="shx-apo-warn" style="display:none"></div>` : ""}
      <label><span>Заметки / испытания отбора</span><input id="as-notes" type="text" placeholder="Победитель испытаний..."/></label>
    </div>`,
    render: (html) => {
      const $dlgRoot = html.closest(".window-content, .application, .dialog");
      const $okBtn = $dlgRoot.find('button[data-action="ok"], button.ok');
      const rebuildPartners = (primaryBatchId, primaryLineage) => {
        const $secBatch = html.find("#as-sec-batch");
        if (!$secBatch.length) return [];
        const prevVal = String($secBatch.val() || "");
        const partners = resolveChimericVaultPartners(sets, primaryLineage, { excludeBatchId: primaryBatchId });
        $secBatch.html(partners.map(b =>
          `<option value="${esc(b.id)}" data-lineage="${esc(b.lineage)}">${esc(getLineageMeta(b.lineage).label)} · ${esc(PROGENOID_KINDS[b.kind]?.short || b.kind)} ×${b.qty}</option>`
        ).join("") || `<option value="">— нет геносемени других легионов —</option>`);
        if (prevVal && partners.some(p => p.id === prevVal)) $secBatch.val(prevVal);
        return partners;
      };
      const sync = () => {
        const p = String(html.find("#as-proto").val() || "classic");
        if (p === "pseudo" && Number(html.find("#as-age").val()) < 19) html.find("#as-age").val(24);
        const $sel = html.find("#as-batch option:selected");
        const batchId = String(html.find("#as-batch").val() || "");
        const batchLin = String($sel.data("lineage") || "");
        const batchSec = String($sel.data("sec") || "");
        const $lin = html.find("#as-lin");
        if (batchId && batchLin) {
          $lin.val(batchLin).prop("disabled", true);
          html.find("#as-lin-hint").show();
        } else {
          $lin.prop("disabled", false);
          html.find("#as-lin-hint").hide();
        }
        const effLin = (batchId && batchLin) ? batchLin : String($lin.val() || "");
        const isChim = p === "chimeric";
        const $secBatchWrap = html.find("#as-sec-batch-wrap").hide();
        const $secWrap = html.find("#as-sec-wrap").hide();
        const $chimInfo = html.find("#as-chim-info").hide();
        const $chimErr = html.find("#as-chim-err").hide();
        let blocked = false;
        if (isChim) {
          if (batchId && batchLin) {
            if (batchSec && batchSec !== batchLin) {
              $chimInfo.text(`Выбранная партия уже химерная: ${getLineageMeta(batchLin).label} + ${getLineageMeta(batchSec).label}.`).show();
            } else {
              const partners = rebuildPartners(batchId, batchLin);
              $secBatchWrap.show();
              if (!partners.length) {
                $chimErr.text("⚠ В Генном Своде нет геносемени другого легиона — Химерная спайка со складом невозможна.").show();
                blocked = true;
              } else {
                const lin2 = String(html.find("#as-sec-batch option:selected").data("lineage") || "");
                $chimInfo.text(`Списание со склада: 1 ед. (${getLineageMeta(batchLin).label}) + 1 ед. (${getLineageMeta(lin2).label}).`).show();
              }
            }
          } else {
            $secWrap.show();
            const $secSel = html.find("#as-sec");
            $secSel.find("option").each((_, opt) => {
              const v = String(opt.value || "");
              opt.disabled = Boolean(v && v === effLin);
            });
            if (String($secSel.val() || "") === effLin) $secSel.val("");
            if (!String($secSel.val() || "")) {
              $chimErr.text("Выберите вторую линию (другой легион) для Химерной спайки.").show();
              blocked = true;
            }
          }
        }
        $okBtn.prop("disabled", blocked);
      };
      html.find("#as-proto, #as-batch, #as-lin, #as-sec-batch, #as-sec").on("change", sync);
      sync();
    },
    buttons: {
      ok: {
        icon: '<i class="fas fa-user-plus"></i>', label: "Принять в Апотекарион",
        callback: async (html) => {
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const protocol = String(html.find("#as-proto").val() || "classic");
          const batchId = String(html.find("#as-batch").val() || "");
          let lineage = String(html.find("#as-lin").val() || "XIII");
          let secondaryLineage = "";
          let purity = "stable", maturity = "16-90", source = "legionary", missingOrgans = [];

          if (protocol === "chimeric") {
            const check = validateChimericSpliceSelection({
              vault: cur.vault,
              primaryBatchId: batchId,
              primaryLineage: lineage,
              secondaryBatchId: String(html.find("#as-sec-batch").val() || ""),
              secondaryLineage: String(html.find("#as-sec").val() || ""),
              sets: 1
            });
            if (!check.ok) {
              ui.notifications.warn(check.error);
              return false;
            }
            lineage = check.primaryLineage;
            secondaryLineage = check.secondaryLineage;
            if (batchId) {
              const b = cur.vault.find(x => x.id === batchId);
              if (b) {
                purity = b.purity || "stable";
                maturity = b.maturity || "16-90";
                source = b.source || "legionary";
                missingOrgans = Array.isArray(b.missingOrgans) ? [...b.missingOrgans] : [];
              }
            }
            for (const c of check.consume) {
              cur = consumeVaultUnits(cur, c.id, c.qty).state;
            }
          } else if (batchId) {
            const b = cur.vault.find(x => x.id === batchId);
            if (b) {
              lineage = b.lineage;
              if (b.secondaryLineage && b.secondaryLineage !== b.lineage) secondaryLineage = b.secondaryLineage;
              purity = b.purity || "stable";
              maturity = b.maturity || "16-90";
              source = b.source || "legionary";
              missingOrgans = Array.isArray(b.missingOrgans) ? [...b.missingOrgans] : [];
              cur = consumeVaultUnits(cur, batchId, 1).state;
            }
          }
          const asp = createAspirant({
            name: String(html.find("#as-name").val() || "Аспирант").trim(),
            sourceActorUuid: String(preset?.uuid || ""),
            age: Number(html.find("#as-age").val()) || 11,
            origin: String(html.find("#as-orig").val() || "").trim(),
            lineage, secondaryLineage, protocol, purity, maturity, source, missingOrgans,
            notes: String(html.find("#as-notes").val() || "").trim()
          });
          cur.aspirants.unshift(asp);
          // Еретические протоколы добавляют DP кораблю (если не отключено).
          const dpAdd = Number(ASCENSION_PROTOCOLS[protocol]?.dpGain) || 0;
          cur = pushApothecarionLog(cur, {
            kind: "aspirant", tone: "ok",
            title: `Принят аспирант: ${asp.name}`,
            text: `${asp.age} лет · ${getLineageMeta(lineage).label} · ${ASCENSION_PROTOCOLS[protocol]?.label || protocol}.`
          });
          const upd = { "system.apothecarion": cur };
          if (dpAdd > 0) upd["system.defilement"] = (Number(sheet.actor.system?.defilement) || 0) + dpAdd;
          await sheet.actor.update(upd);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 490 }).render(true);
}

function runAspirantScreening(sheet, aspId) {
  return withApoLock(sheet.actor, async () => {
    const diag = inspectShipApothecarion(sheet.actor);
    if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
    const chief = resolveChiefApothecary(sheet.actor);
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const snapAsp = snap.aspirants.find(a => a.id === aspId);
    if (!snapAsp) return;
    const meta = getLineageMeta(snapAsp.lineage);
    const thr = chief.flAi + diag.flCondMod;
    const roll = await (new Roll("1d100")).evaluate();
    const incRoll = await (new Roll("1d10")).evaluate();
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const idx = cur.aspirants.findIndex(a => a.id === aspId);
    if (idx < 0) return;
    const asp = cur.aspirants[idx];
    const res = screenAspirant(asp, {
      rollVal: roll.total, threshold: thr, incompatD10: incRoll.total,
      unnatural: chief.unnaturalInt || 0
    });
    cur.aspirants[idx] = res.aspirant;
    const outcome = res.detected
      ? (res.incompatible
        ? `Несовместим! Анализ заранее выявил отторжение (${res.rejPct}%: 1d10=${incRoll.total}) — комплект органов сохранён, аспирант отбракован.`
        : `Совместим! Генетический анализ пройден (${res.test.deg} усп.), кандидат допущен к Операции 1.`)
      : `Анализ неясен (провал ${res.test.deg} пров.): риск скрытой несовместимости проявится только на Операции 1!`;
    const next = pushApothecarionLog(cur, {
      kind: "screen", tone: (res.detected && !res.incompatible) ? "ok" : "warn",
      title: `Скрининг: ${asp.name}`, text: outcome
    });
    await persistApoState(sheet, next);
    await postApoChat(sheet.actor, {
      title: `Апотекарион — Генетический скрининг (${asp.name})`,
      subtitle: meta.label,
      lines: [`For.Lore (Astartes Implants)+0 + условия (${SGN(diag.flCondMod)}): <b>${roll.total}</b> / <b>${thr}</b>`, `Шанс несовместимости линии: <b>${res.rejPct}%</b>`],
      outcome, tone: (res.detected && !res.incompatible) ? "ok" : "bad", rolls: [roll, incRoll]
    });
  });
}

function openImplantOpDialog(sheet, aspId, opId) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const chief = resolveChiefApothecary(sheet.actor);
  const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const asp = cur.aspirants.find(a => a.id === aspId);
  const op = IMPLANT_OP_BY_ID[opId];
  if (!asp || !op) return;
  const meta = getLineageMeta(asp.lineage);
  const calc = calcOperationModifiers({
    op, protocolKey: asp.protocol, age: asp.age,
    facility: diag.facility, qualityMod: diag.qualityMod,
    purityKey: asp.purity, maturityKey: asp.maturity,
    lineageRules: meta.rules, chiefBonus: chief.toolBonus,
    taintedAllowedNoPenalty: chief.isConsortium
  });
  const baseMed = op.medStat === "ag" ? chief.medAg : chief.medInt;
  const medDef = baseMed + calc.medTotalMod;
  const flDef  = chief.flAi + calc.flTotalMod;
  const bd = calc.breakdown;
  const bdLine = `Условия ${SGN(bd.facilityMed)}/${SGN(bd.facilityFl)} · Качество ${SGN(bd.qualityMod)} · Возраст ${SGN(bd.ageMod)} · Операция ${SGN(bd.opMed)}/${SGN(bd.opFl)}${bd.legionBonus ? ` · Легион ${SGN(bd.legionBonus)}` : ""}${bd.purityMod ? ` · Чистота ${SGN(bd.purityMod)}` : ""}`;
  const pseudoWarn = asp.protocol === "pseudo"
    ? `<div class="shx-apo-warn">Псевдо-Астартес (${asp.age} лет): требуется хирург с <b>Mastery (Medicae)</b> и <b>Mastery (FL: AI)</b>; возрастной штраф ${SGN(calcPseudoAstartesSummary(asp.age).mod)}.</div>`
    : "";

  new Dialog({
    title: `${op.name} — ${asp.name}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note" id="op-bd-note"><b>${esc(op.group)}</b> · Длительность: ${esc(op.duration)} · Идеальный возраст: ${op.ageMin}–${op.ageMax} лет.<br/>${esc(bdLine)}</div>
      ${pseudoWarn}
      ${op.noAnesthesia ? `<div class="shx-apo-warn">Операция БЕЗ наркоза (стр. 485): при успехе аспирант проходит болевой тест T−40+5×X и W−30+5×X!</div>` : ""}
      <div class="shx-apo-grid2">
        <label><span>Предел ${op.medStat === "ag" ? "Medicae(A)" : "Medicae(I)"}</span><input id="op-med" type="number" value="${medDef}"/></label>
        <label><span>Предел FL(AI)</span><input id="op-fl" type="number" value="${flDef}"/></label>
      </div>
      <div class="shx-apo-grid2">
        <label><span>Ассистенты (0–4, по +5 Med)</span><input id="op-ast" type="number" min="0" max="4" value="0"/></label>
        <label><span>Возраст кандидата сейчас</span><input id="op-age" type="number" min="8" max="60" value="${asp.age}"/></label>
      </div>
      ${op.noAnesthesia ? `<label class="shx-apo-chk"><input id="op-anes" type="checkbox" checked/> <span>Аспирант выдержал болевой шок (снимите галочку, если провал W→0)</span></label>` : ""}
    </div>`,
    render: (html) => {
      const recalcByAge = () => {
        const curAge = Math.max(8, Math.min(60, Number(html.find("#op-age").val()) || asp.age));
        const nextCalc = calcOperationModifiers({
          op, protocolKey: asp.protocol, age: curAge,
          facility: diag.facility, qualityMod: diag.qualityMod,
          purityKey: asp.purity, maturityKey: asp.maturity,
          lineageRules: meta.rules, chiefBonus: chief.toolBonus,
          taintedAllowedNoPenalty: chief.isConsortium
        });
        html.find("#op-med").val(baseMed + nextCalc.medTotalMod);
        html.find("#op-fl").val(chief.flAi + nextCalc.flTotalMod);
        const nb = nextCalc.breakdown;
        const nLine = `Условия ${SGN(nb.facilityMed)}/${SGN(nb.facilityFl)} · Качество ${SGN(nb.qualityMod)} · Возраст ${SGN(nb.ageMod)} · Операция ${SGN(nb.opMed)}/${SGN(nb.opFl)}${nb.legionBonus ? ` · Легион ${SGN(nb.legionBonus)}` : ""}${nb.purityMod ? ` · Чистота ${SGN(nb.purityMod)}` : ""}`;
        html.find("#op-bd-note").html(`<b>${esc(op.group)}</b> · Длительность: ${esc(op.duration)} · Идеальный возраст: ${op.ageMin}–${op.ageMax} лет.<br/>${esc(nLine)}`);
      };
      html.find("#op-age").on("input change", recalcByAge);
    },
    buttons: {
      go: {
        icon: '<i class="fas fa-scalpel"></i>', label: "Провести операцию",
        callback: async (html) => {
          const ast = Math.max(0, Math.min(4, Number(html.find("#op-ast").val()) || 0));
          const medThr = (Number(html.find("#op-med").val()) || 0) + ast * 5;
          const flThr  = Number(html.find("#op-fl").val()) || 0;
          const newAge = Math.max(8, Math.min(60, Number(html.find("#op-age").val()) || asp.age));
          const anesPass = !op.noAnesthesia || html.find("#op-anes").is(":checked");
          const mr = await (new Roll("1d100")).evaluate();
          const fr = await (new Roll("1d100")).evaluate();
          const rolls = [mr, fr];
          let incompatD10 = 10;
          if (op.id === "op1_core" && asp.compatible === null) {
            const ir = await (new Roll("1d10")).evaluate();
            incompatD10 = ir.total;
            rolls.push(ir);
          }
          const latest = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const idx = latest.aspirants.findIndex(a => a.id === aspId);
          if (idx < 0) return;
          const targetAsp = { ...latest.aspirants[idx], age: newAge };
          const res = applyImplantOperation(targetAsp, op.id, {
            medRoll: mr.total, medThreshold: medThr,
            medUnnatural: op.medStat === "ag" ? (chief.unnaturalAg || 0) : (chief.unnaturalInt || 0),
            flRoll: fr.total, flThreshold: flThr,
            flUnnatural: chief.unnaturalInt || 0,
            incompatD10, anesthesiaPass: anesPass
          });
          if (!res.ok) return ui.notifications.warn(res.error);
          latest.aspirants[idx] = res.aspirant;
          const outcome = res.success
            ? `Успех (${res.successes} усп.): операция «${op.name}» завершена!${res.reason ? ` ${res.reason}` : ""}`
            : `${res.fatal ? "ЛЕТАЛЬНЫЙ ИСХОД" : `Провал (${res.failures} пров.)`}: ${res.reason}`;
          const logged = pushApothecarionLog(latest, {
            kind: "implant", tone: res.success ? "ok" : "bad",
            title: `${asp.name} · ${op.name}`, text: outcome
          });
          await persistApoState(sheet, logged);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — ${op.name}`,
            subtitle: `${asp.name} (${meta.label})`,
            lines: [
              `Medicae: <b>${mr.total}</b> / <b>${medThr}</b> (${res.medTest.success ? `${res.medTest.deg} усп.` : `${res.medTest.deg} пров.`})`,
              `FL(AI): <b>${fr.total}</b> / <b>${flThr}</b> (${res.flTest.success ? `${res.flTest.deg} усп.` : `${res.flTest.deg} пров.`})`
            ],
            outcome, tone: res.success ? "ok" : "bad", rolls
          });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }, { width: 500 }).render(true);
}

function openFastProtocolDialog(sheet, aspId) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const chief = resolveChiefApothecary(sheet.actor);
  const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const asp = cur.aspirants.find(a => a.id === aspId);
  if (!asp) return;
  const proto = ASCENSION_PROTOCOLS[asp.protocol] || ASCENSION_PROTOCOLS.raptor;
  const meta = getLineageMeta(asp.lineage);
  const calc = calcOperationModifiers({
    op: null, protocolKey: asp.protocol, age: asp.age,
    facility: diag.facility, qualityMod: diag.qualityMod,
    purityKey: asp.purity, maturityKey: asp.maturity,
    lineageRules: meta.rules, chiefBonus: chief.toolBonus,
    taintedAllowedNoPenalty: chief.isConsortium
  });
  const medDef = chief.medInt + calc.medTotalMod;
  const flDef  = chief.flAi + calc.flTotalMod;

  new Dialog({
    title: `${proto.label} — ${asp.name}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">${esc(proto.desc)}</div>
      <div class="shx-apo-grid2">
        <label><span>Предел Medicae(I)</span><input id="fp-med" type="number" value="${medDef}"/></label>
        <label><span>Предел FL(AI)</span><input id="fp-fl" type="number" value="${flDef}"/></label>
      </div>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-bolt"></i>', label: "Запустить ускоренный цикл",
        callback: async (html) => {
          const mT = Number(html.find("#fp-med").val()) || 0;
          const fT = Number(html.find("#fp-fl").val()) || 0;
          const mr = await (new Roll("1d100")).evaluate();
          const fr = await (new Roll("1d100")).evaluate();
          const rr = await (new Roll("1d10")).evaluate();
          const latest = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const idx = latest.aspirants.findIndex(a => a.id === aspId);
          if (idx < 0) return;
          const res = applyFastProtocol(latest.aspirants[idx], {
            medRoll: mr.total, medThreshold: mT, medUnnatural: chief.unnaturalInt || 0,
            flRoll: fr.total, flThreshold: fT, flUnnatural: chief.unnaturalInt || 0,
            rejectD10: rr.total
          });
          latest.aspirants[idx] = res.aspirant;
          const logged = pushApothecarionLog(latest, {
            kind: "fast", tone: res.success ? "ok" : "bad",
            title: `${asp.name} · ${proto.label}`, text: res.reason
          });
          await persistApoState(sheet, logged);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — ${proto.label}`,
            subtitle: `${asp.name} (${meta.label})`,
            lines: [
              `Medicae: <b>${mr.total}</b> / <b>${mT}</b> · FL(AI): <b>${fr.total}</b> / <b>${fT}</b>`,
              `Проверка отторжения (1d10): <b>${rr.total}</b>`
            ],
            outcome: res.reason, tone: res.success ? "ok" : "bad", rolls: [mr, fr, rr]
          });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }, { width: 470 }).render(true);
}

function openHypnoDialog(sheet, aspId) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.hypnoCapsules) return ui.notifications.warn("Нет активных капсул гипно-индоктринации (нужен Апотекарион Астартес или Кельи Астартес).");
  const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const asp = cur.aspirants.find(a => a.id === aspId);
  if (!asp) return;
  const doneSet = new Set(asp.hypnoDone || []);
  const opts = [`<option value="loyalty">Промывка верности (${asp.loyaltySessions || 0}/10 сеансов, −60 сопр. приказам)</option>`]
    .concat(HYPNO_TARGETS.map(t => `<option value="${t.id}">${doneSet.has(t.id) ? "✓ " : ""}${esc(t.label)}</option>`)).join("");
  new Dialog({
    title: `Гипно-индоктринация — ${asp.name}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">DoomBC Core (стр. 486): 24 ч в капсуле гипно-индоктринации + «ментальный отдых» тяжёлыми тренировками.</div>
      <label><span>Цель сеанса</span><select id="hy-tgt">${opts}</select></label>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-brain"></i>', label: "Провести 24 ч сеанс",
        callback: async (html) => {
          const tgt = String(html.find("#hy-tgt").val() || "loyalty");
          const latest = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const idx = latest.aspirants.findIndex(a => a.id === aspId);
          if (idx < 0) return;
          latest.aspirants[idx] = applyHypnoSession(latest.aspirants[idx], tgt);
          const lbl = tgt === "loyalty"
            ? `Сеанс верности (${latest.aspirants[idx].loyaltySessions}/10)`
            : (HYPNO_TARGETS.find(x => x.id === tgt)?.label || tgt);
          const logged = pushApothecarionLog(latest, {
            kind: "hypno", tone: "ok", title: `Гипно-индоктринация: ${asp.name}`, text: lbl
          });
          await persistApoState(sheet, logged);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }).render(true);
}

function runSalvageDeadAspirant(sheet, aspId) {
  return withApoLock(sheet.actor, async () => {
    const diag = inspectShipApothecarion(sheet.actor);
    if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
    const chief = resolveChiefApothecary(sheet.actor);
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const snapAsp = snap.aspirants.find(a => a.id === aspId);
    if (!snapAsp) return;
    const thr = chief.medInt + diag.medCondMod + chief.toolBonus - 60;
    const roll = await (new Roll("1d100")).evaluate();
    const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const idx = cur.aspirants.findIndex(a => a.id === aspId);
    if (idx < 0) return;
    const asp = cur.aspirants[idx];
    cur.aspirants[idx] = { ...asp, salvaged: true };
    let next = cur;
    let outcome = "";
    if (test.success) {
      next = addVaultBatch(next, {
        lineage: asp.lineage, secondaryLineage: asp.secondaryLineage,
        kind: "organSet", generation: asp.protocol === "primaris" ? "primaris" : "firstborn",
        source: asp.source, maturity: asp.maturity, purity: "degraded", qty: 1,
        note: `Спасено с тела ${asp.name}`
      }).state;
      outcome = `Успех (${test.deg} усп.): уцелевшие органы извлечены и регенерированы в Генный Свод (чистота: Деградировавшее).`;
    } else {
      outcome = `Провал (${test.deg} пров.): органы слишком повреждены для повторного использования.`;
    }
    next = pushApothecarionLog(next, { kind: "salvage", tone: test.success ? "ok" : "warn", title: `Спасение органов: ${asp.name}`, text: outcome });
    await persistApoState(sheet, next);
    await postApoChat(sheet.actor, {
      title: `Апотекарион — Спасение органов (стр. 485 · ${asp.name})`,
      lines: [`Medicae−60 + условия (${SGN(diag.medCondMod)}) + инстр. (${SGN(chief.toolBonus)}): <b>${roll.total}</b> / <b>${thr}</b>`],
      outcome, tone: test.success ? "ok" : "bad", rolls: [roll]
    });
  });
}

function runGraduateAspirant(sheet, aspId) {
  return withApoLock(sheet.actor, async () => {
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const snapAsp = snap.aspirants.find(a => a.id === aspId);
    if (!snapAsp) return;
    if (snapAsp.status === "graduated") return ui.notifications.warn("Этот аспирант уже вознесён в Боевые Братья.");
    const payload = buildAstartesActorData(snapAsp, {
      shipName: sheet.actor.name,
      alignment: sheet.actor.system?.crewIsChaos ? "heretic" : "loyalist"
    });
    const created = await Actor.create(payload);
    if (!created) return;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const idx = cur.aspirants.findIndex(a => a.id === aspId);
    if (idx < 0) return;
    const asp = cur.aspirants[idx];
    cur.aspirants[idx] = { ...asp, status: "graduated", graduatedActorUuid: created.uuid };
    const logged = pushApothecarionLog(cur, {
      kind: "graduate", tone: "ok",
      title: `Вознесён Боевой Брат: ${created.name}`,
      text: `${getLineageMeta(asp.lineage).label} · ${ASCENSION_PROTOCOLS[asp.protocol]?.label || asp.protocol}. Создан Актор.`
    });
    await persistApoState(sheet, logged);
    await postApoChat(sheet.actor, {
      title: "Апотекарион — Вознесение Завершено",
      subtitle: created.name,
      lines: [`Линия: <b>${esc(getLineageMeta(asp.lineage).label)}</b>`, `Протокол: <b>${esc(ASCENSION_PROTOCOLS[asp.protocol]?.label || asp.protocol)}</b>`],
      outcome: `Аспирант ${created.name} стал полноценным Адептус Астартес!`, tone: "ok"
    });
    created.sheet?.render(true);
  });
}

// ═══════════════════════════════════════════════════════════════════════════
//  МИКСИН И БИНДИНГ СЛУШАТЕЛЕЙ
// ═══════════════════════════════════════════════════════════════════════════

export const ShipApothecarionMixin = {
  /** Перехват Drag & Drop Актора на слот Главного Апотекария или Операционного Стола. */
  async _onDropApothecarionActor(event, data) {
    const zone = event?.target?.closest?.("[data-apo-drop]")?.dataset?.apoDrop;
    if (!zone) return false;
    const uuid = data.uuid
      || (data.type === "Actor" && data.id ? `Actor.${data.id}` : null)
      || (data.type === "Token" && data.sceneId && data.tokenId ? `Scene.${data.sceneId}.Token.${data.tokenId}` : null);
    if (!uuid) return false;
    let doc = null; try { doc = await fromUuid(uuid); } catch (_e) {}
    const actor = doc?.actor ?? doc;
    if (!actor || actor.id === this.actor.id) return false;
    if (!this.actor.isOwner) {
      ui.notifications.warn("Назначать персонал и пациентов Апотекариона может только владелец корабля или ГМ.");
      return true;
    }
    const cur = normalizeApothecarionState(this.actor.system?.apothecarion);
    if (zone === "chief") {
      const { apothecarion, officers } = planAssignChiefApothecary(this.actor, {
        uuid, name: actor.name, img: actor.img
      });
      await this.actor.update({ "system.apothecarion": apothecarion, "system.officers": officers });
      ui.notifications.info(`${actor.name} назначен Старшим Апотекарием «${this.actor.name}».`);
      return true;
    }
    if (zone === "patient") {
      cur.patientUuid = uuid;
      await persistApoState(this, cur);
      ui.notifications.info(`${actor.name} помещён на Операционный Стол Апотекариона.`);
      return true;
    }
    if (zone === "aspirant") {
      openAddAspirantDialog(this, {
        uuid,
        name: actor.name,
        origin: actor.system?.homeworldName || actor.system?.bio?.homeworld || "Имперский мир"
      });
      return true;
    }
    return false;
  }
};

export function bindApothecarionPublicListeners(sheet, html) {
  // Переключение внутренних подвкладок (Свод / Вознесение / Операционная / Летопись) доступно всем.
  html.find("[data-apo-subtab]").on("click", ev => {
    sheet._apoSubtab = ev.currentTarget.dataset.apoSubtab || "vault";
    sheet.render(false);
  });
  // Фильтры Генного Свода (клиентские).
  html.find(".apo-filter").on("change", ev => {
    ev.stopPropagation();
    sheet._apoFilters = {
      lineage: String(html.find(".apo-filter[data-f='lineage']").val() || ""),
      kind:    String(html.find(".apo-filter[data-f='kind']").val() || ""),
      purity:  String(html.find(".apo-filter[data-f='purity']").val() || "")
    };
    sheet.render(false);
  });
  // Открыть лист Главного Апотекария, Пациента или выпущенного Боевого Брата.
  html.find(".apo-open-actor").on("click", async ev => {
    const uuid = ev.currentTarget.dataset.uuid;
    if (!uuid) return;
    const doc = await fromUuid(uuid);
    (doc?.actor ?? doc)?.sheet?.render(true);
  });
}

export function bindApothecarionListeners(sheet, html) {
  // Визуальная подсветка зон перетаскивания (Старший Апотекарий, Операционный Стол, Аспиранты).
  html.find("[data-apo-drop]")
    .on("dragover", ev => { ev.preventDefault(); ev.currentTarget.classList.add("is-dragover"); })
    .on("dragenter", ev => { ev.currentTarget.classList.add("is-dragover"); })
    .on("dragleave", ev => {
      if (!ev.currentTarget.contains(ev.relatedTarget)) ev.currentTarget.classList.remove("is-dragover");
    })
    .on("drop", ev => { ev.currentTarget.classList.remove("is-dragover"); });

  // Назначение / снятие Старшего Апотекария (двусторонняя синхронизация с ростером должностей).
  html.find(".apo-pick-chief").on("click", () => openActorPickerDialog(sheet, {
    title: "Назначить Старшего Апотекария",
    filterFn: a => ["character", "daemon", "demonPrince"].includes(a.type),
    onPick: async uuid => {
      let doc = null; try { doc = await fromUuid(uuid); } catch (_e) {}
      const off = doc?.actor ?? doc;
      const { apothecarion, officers } = planAssignChiefApothecary(sheet.actor, {
        uuid, name: off?.name || "", img: off?.img || ""
      });
      await sheet.actor.update({ "system.apothecarion": apothecarion, "system.officers": officers });
      if (off?.name) ui.notifications.info(`${off.name} — Старший Апотекарий на «${sheet.actor.name}».`);
    }
  }));
  html.find(".apo-clear-chief").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const { apothecarion, officers } = planClearChiefApothecary(sheet.actor);
    await sheet.actor.update({ "system.apothecarion": apothecarion, "system.officers": officers });
    ui.notifications.info(`Должность «Старший Апотекарий» на «${sheet.actor.name}» освобождена.`);
  });

  // Назначение / снятие Пациента Операционного Стола.
  html.find(".apo-pick-patient").on("click", () => openActorPickerDialog(sheet, {
    title: "Выбрать Астартес на Операционный Стол",
    filterFn: a => ["character", "daemon", "demonPrince"].includes(a.type),
    onPick: async uuid => {
      const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
      cur.patientUuid = uuid;
      await persistApoState(sheet, cur);
    }
  }));
  html.find(".apo-clear-patient").on("click", async () => {
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    cur.patientUuid = "";
    await persistApoState(sheet, cur);
  });

  // ── Генный Свод ──
  html.find(".apo-vault-add").on("click", () => openAddVaultDialog(sheet));
  html.find(".apo-vault-cultivate").on("click", ev => runCultivateBatch(sheet, ev.currentTarget.closest("[data-batch-id]")?.dataset.batchId));
  html.find(".apo-vault-clone").on("click", ev => runCloneProgenoid(sheet, ev.currentTarget.closest("[data-batch-id]")?.dataset.batchId));
  html.find(".apo-vault-assess").on("click", ev => runAssessBatch(sheet, ev.currentTarget.closest("[data-batch-id]")?.dataset.batchId));
  html.find(".apo-vault-cleanse").on("click", ev => runCleanseBatch(sheet, ev.currentTarget.closest("[data-batch-id]")?.dataset.batchId));
  html.find(".apo-vault-tocargo").on("click", ev => runMoveBatchToCargo(sheet, ev.currentTarget.closest("[data-batch-id]")?.dataset.batchId));
  html.find(".apo-cargo-import").on("click", ev => runImportCargoToVault(sheet, ev.currentTarget.dataset.itemId));
  html.find(".apo-stasis-tick").on("click", () => runStasisDegradeTick(sheet));
  html.find(".apo-vault-qty").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-batch-id]")?.dataset.batchId;
    const delta = Number(ev.currentTarget.dataset.delta) || 0;
    if (!id || !delta) return;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const b = cur.vault.find(x => x.id === id);
    if (!b) return;
    b.qty = Math.max(0, (Number(b.qty) || 1) + delta);
    if (b.qty <= 0) cur.vault = cur.vault.filter(x => x.id !== id);
    await persistApoState(sheet, cur);
  });
  html.find(".apo-vault-del").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-batch-id]")?.dataset.batchId;
    if (!id) return;
    const ok = await Dialog.confirm({ title: "Утилизировать образец?", content: "<p>Удалить эту партию геносемени из Генного Свода?</p>" });
    if (!ok) return;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    cur.vault = cur.vault.filter(x => x.id !== id);
    await persistApoState(sheet, cur);
  });

  // ── Конвейер Вознесения (Именные аспиранты) ──
  html.find(".apo-asp-add").on("click", () => openAddAspirantDialog(sheet));
  html.find(".apo-asp-screen").on("click", ev => runAspirantScreening(sheet, ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId));
  html.find(".apo-asp-canis").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const a = cur.aspirants.find(x => x.id === id);
    if (!a) return;
    a.canisHelixDone = true;
    await persistApoState(sheet, pushApothecarionLog(cur, { kind: "canis", tone: "ok", title: `Канис Хеликс: ${a.name}`, text: "Инъекция Канис Хеликс проведена (VI Легион)." }));
  });
  html.find(".apo-asp-sarco").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const a = cur.aspirants.find(x => x.id === id);
    if (!a) return;
    a.sarcophagusDone = true;
    await persistApoState(sheet, pushApothecarionLog(cur, { kind: "sarcophagus", tone: "ok", title: `Саркофаг Сангвиния: ${a.name}`, text: "2-летний цикл Инсангвинационного Саркофага завершён." }));
  });
  html.find(".apo-asp-op").on("click", ev => {
    const aspId = ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId;
    const opId  = ev.currentTarget.dataset.opId;
    if (aspId && opId) openImplantOpDialog(sheet, aspId, opId);
  });
  html.find(".apo-asp-fast").on("click", ev => openFastProtocolDialog(sheet, ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId));
  html.find(".apo-asp-hypno").on("click", ev => openHypnoDialog(sheet, ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId));
  html.find(".apo-asp-salvage").on("click", ev => runSalvageDeadAspirant(sheet, ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId));
  html.find(".apo-asp-graduate").on("click", ev => runGraduateAspirant(sheet, ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId));
  html.find(".apo-asp-del").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-asp-id]")?.dataset.aspId;
    if (!id) return;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    cur.aspirants = cur.aspirants.filter(x => x.id !== id);
    await persistApoState(sheet, cur);
  });

  // ── Когорты и Фермы ──
  html.find(".apo-cohort-add").on("click", () => openAddCohortDialog(sheet));
  html.find(".apo-cohort-run").on("click", ev => runCohortCycle(sheet, ev.currentTarget.closest("[data-cohort-id]")?.dataset.cohortId));
  html.find(".apo-cohort-grad").on("click", ev => graduateCohortBrother(sheet, ev.currentTarget.closest("[data-cohort-id]")?.dataset.cohortId));
  html.find(".apo-cohort-del").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-cohort-id]")?.dataset.cohortId;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    cur.cohorts = cur.cohorts.filter(x => x.id !== id);
    await persistApoState(sheet, cur);
  });
  html.find(".apo-farm-add").on("click", () => openAddFarmDialog(sheet));
  html.find(".apo-farm-harvest").on("click", ev => runHarvestFarm(sheet, ev.currentTarget.closest("[data-farm-id]")?.dataset.farmId));
  html.find(".apo-farm-del").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-farm-id]")?.dataset.farmId;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    cur.farms = cur.farms.filter(x => x.id !== id);
    await persistApoState(sheet, cur);
  });

  // ── Операционный Стол ──
  html.find(".apo-op-rubicon").on("click", () => runRubiconPrimaris(sheet));
  html.find(".apo-op-restore").on("click", () => openRestoreOrganDialog(sheet));
  html.find(".apo-op-chimera").on("click", () => openChimericGraftDialog(sheet));
  html.find(".apo-op-extract").on("click", () => openExtractProgenoidDialog(sheet));
  html.find(".apo-op-susan").on("click", () => runSusanRevive(sheet));
  html.find(".apo-op-care").on("click", () => runIntensiveCare(sheet));

  // ── Журнал и Настройки DBC ──
  html.find(".apo-log-del").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const row = ev.currentTarget.closest("[data-log-idx]");
    const id = String(row?.dataset.logId || "");
    const index = Number(row?.dataset.logIdx ?? -1);
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    await persistApoState(sheet, removeApothecarionLogEntry(cur, { id, index }));
  });
  html.find(".apo-log-clear").on("click", async () => {
    const ok = await Dialog.confirm({ title: "Очистить всю летопись?", content: "<p>Удалить все записи из летописи Апотекариона?</p>" });
    if (!ok) return;
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    cur.log = [];
    await persistApoState(sheet, cur);
  });
  html.find(".apo-open-settings").on("click", () => {
    import("../../apps/settings/app.mjs").then(m => m.openSystemSettings?.({ tab: "rules" })).catch(() => {});
  });
}
