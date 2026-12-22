// module/sheets/ship/apothecarion-ops-cohorts.mjs
// Диалоги и операции когорт рекрутов и ферм геносемени Корабельного Апотекариона.

import {
  PROGENOID_KINDS,
  ASCENSION_PROTOCOLS,
  getLineageMeta,
  calcOperationModifiers
} from "../../constants/ship-apothecarion.mjs";
import {
  getApothecarionConfig,
  inspectShipApothecarion,
  resolveChiefApothecary,
  normalizeApothecarionState,
  pushApothecarionLog,
  resolveChimericVaultPartners,
  validateChimericSpliceSelection,
  addVaultBatch,
  consumeVaultUnits,
  resolveCohortRun,
  harvestGeneFarm,
  buildAstartesActorData
} from "../../helpers/ship-apothecarion.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { withApoLock, persistApoState, postApoChat, lineageSelectOptions } from "./apothecarion-ops-shared.mjs";

export function openAddCohortDialog(sheet) {
  const config = getApothecarionConfig();
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const setBatches = state.vault.filter(b => b.kind === "organSet" || b.kind === "progenoid");
  const batchOpts = [`<option value="">— без списания со склада (свободно) —</option>`]
    .concat(setBatches.map(b => {
      const m = getLineageMeta(b.lineage);
      const secTag = b.secondaryLineage && b.secondaryLineage !== b.lineage ? ` + ${getLineageMeta(b.secondaryLineage).label}` : "";
      return `<option value="${esc(b.id)}" data-lineage="${esc(b.lineage)}" data-sec="${esc(b.secondaryLineage || "")}" data-qty="${b.qty}">${esc(m.label)}${esc(secTag)} · ${esc(PROGENOID_KINDS[b.kind]?.short || b.kind)} ×${b.qty}</option>`;
    })).join("");
  const protoOpts = Object.values(ASCENSION_PROTOCOLS)
    .filter(p => !p.settingKey || config[p.settingKey])
    .filter(p => !p.isPseudo)
    .map(p => `<option value="${p.key}">${esc(p.label)}</option>`).join("");

  new Dialog({
    title: "Новая когорта рекрутов",
    content: `<div class="shx-apo-dlg">
      <label><span>Название когорты / призыва</span><input id="ch-name" type="text" value="Призыв рекрутов"/></label>
      <label><span>Взять геносемя со склада (опц.)</span><select id="ch-batch">${batchOpts}</select></label>
      <div class="shx-apo-grid2">
        <label><span>Линия геносемени</span><select id="ch-lin">${lineageSelectOptions("XIII")}</select></label>
        <label><span>Протокол вознесения</span><select id="ch-proto">${protoOpts}</select></label>
      </div>
      <div id="ch-lin-hint" class="shx-apo-note" style="display:none">Линия жёстко определяется выбранным геносеменем со склада: из прогеноида одного легиона вырастают Астартес только этой линии (для Химерной спайки требуется второе имеющееся геносемя другого легиона).</div>
      ${config.shipApothecarionHeresy ? `
      <label id="ch-sec-batch-wrap" style="display:none"><span>Вторая партия другого легиона со склада (Химера)</span><select id="ch-sec-batch"></select></label>
      <label id="ch-sec-wrap" style="display:none"><span>Вторая линия для Химерной спайки (режим ГМа)</span><select id="ch-sec"><option value="">— выберите другой легион —</option>${lineageSelectOptions("")}</select></label>
      <div id="ch-chim-info" class="shx-apo-note" style="display:none"></div>
      <div id="ch-chim-err" class="shx-apo-warn" style="display:none"></div>` : ""}
      <div class="shx-apo-grid2">
        <label><span>Число рекрутов</span><input id="ch-rec" type="number" min="1" max="500" value="20"/></label>
        <label><span>Комплектов геносемени</span><input id="ch-sets" type="number" min="1" max="500" value="10"/></label>
      </div>
    </div>`,
    render: (html) => {
      const $dlgRoot = html.closest(".window-content, .application, .dialog");
      const $okBtn = $dlgRoot.find('button[data-action="ok"], button.ok');
      const rebuildPartnerBatches = (primaryBatchId, primaryLineage) => {
        const $secBatch = html.find("#ch-sec-batch");
        if (!$secBatch.length) return [];
        const prevVal = String($secBatch.val() || "");
        const partners = resolveChimericVaultPartners(setBatches, primaryLineage, { excludeBatchId: primaryBatchId });
        const optsHtml = partners.map(b =>
          `<option value="${esc(b.id)}" data-lineage="${esc(b.lineage)}" data-qty="${b.qty}">${esc(getLineageMeta(b.lineage).label)} · ${esc(PROGENOID_KINDS[b.kind]?.short || b.kind)} ×${b.qty}</option>`
        ).join("");
        $secBatch.html(optsHtml || `<option value="">— нет геносемени других легионов —</option>`);
        if (prevVal && partners.some(p => p.id === prevVal)) $secBatch.val(prevVal);
        return partners;
      };
      const sync = () => {
        const $sel = html.find("#ch-batch option:selected");
        const batchId = String(html.find("#ch-batch").val() || "");
        const batchLin = String($sel.data("lineage") || "");
        const batchSec = String($sel.data("sec") || "");
        const qty1 = Number($sel.data("qty")) || 0;
        const $lin = html.find("#ch-lin");
        const proto = String(html.find("#ch-proto").val() || "classic");
        const isChim = proto === "chimeric";

        if (batchId && batchLin) {
          $lin.val(batchLin).prop("disabled", true);
          html.find("#ch-lin-hint").show();
        } else {
          $lin.prop("disabled", false);
          html.find("#ch-lin-hint").hide();
        }

        const effLin = (batchId && batchLin) ? batchLin : String($lin.val() || "");
        const $secBatchWrap = html.find("#ch-sec-batch-wrap");
        const $secWrap = html.find("#ch-sec-wrap");
        const $chimInfo = html.find("#ch-chim-info");
        const $chimErr = html.find("#ch-chim-err");
        const $sets = html.find("#ch-sets");
        let blocked = false;

        $secBatchWrap.hide();
        $secWrap.hide();
        $chimInfo.hide();
        $chimErr.hide();

        if (!isChim) {
          const maxN = (batchId && qty1 > 0) ? qty1 : 500;
          $sets.attr("max", maxN);
          if ((Number($sets.val()) || 1) > maxN) $sets.val(maxN);
        } else if (batchId && batchLin) {
          if (batchSec && batchSec !== batchLin) {
            $chimInfo.text(`Выбранная партия уже химерная: ${getLineageMeta(batchLin).label} + ${getLineageMeta(batchSec).label}.`).show();
            $sets.attr("max", qty1 || 1);
            if ((Number($sets.val()) || 1) > (qty1 || 1)) $sets.val(qty1 || 1);
          } else {
            const partners = rebuildPartnerBatches(batchId, batchLin);
            $secBatchWrap.show();
            if (!partners.length) {
              $chimErr.text("⚠ В Генном Своде нет геносемени другого легиона — Химерная спайка со складом невозможна. Добавьте образец другой линии в Свод или выберите другой протокол.").show();
              blocked = true;
            } else {
              const $b2 = html.find("#ch-sec-batch option:selected");
              const lin2 = String($b2.data("lineage") || "");
              const qty2 = Number($b2.data("qty")) || 0;
              const maxComb = Math.min(qty1, qty2) * 2;
              $sets.attr("max", maxComb);
              if ((Number($sets.val()) || 1) > maxComb) $sets.val(maxComb);
              const want = Math.max(1, Number($sets.val()) || 1);
              const use1 = want <= 1 ? 1 : Math.ceil(want / 2);
              const use2 = want <= 1 ? 1 : Math.max(1, want - use1);
              $chimInfo.text(`Химерное списание: ${use1} ед. (${getLineageMeta(batchLin).label}) + ${use2} ед. (${getLineageMeta(lin2).label}) → ${want} химерн. компл.`).show();
            }
          }
        } else {
          $secWrap.show();
          const $secSel = html.find("#ch-sec");
          $secSel.find("option").each((_, opt) => {
            const v = String(opt.value || "");
            opt.disabled = Boolean(v && v === effLin);
          });
          if (String($secSel.val() || "") === effLin) $secSel.val("");
          $sets.attr("max", 500);
          if (!String($secSel.val() || "")) {
            $chimErr.text("Выберите вторую линию (другой легион) для Химерной спайки.").show();
            blocked = true;
          }
        }
        $okBtn.prop("disabled", blocked);
      };
      html.find("#ch-batch, #ch-proto, #ch-lin, #ch-sec-batch, #ch-sec, #ch-sets").on("change input", sync);
      sync();
    },
    buttons: {
      ok: {
        icon: '<i class="fas fa-users"></i>', label: "Сформировать когорту",
        callback: (html) => withApoLock(sheet.actor, async () => {
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const batchId = String(html.find("#ch-batch").val() || "");
          let lineage = String(html.find("#ch-lin").val() || "XIII");
          let sets = Math.max(1, Number(html.find("#ch-sets").val()) || 1);
          const recruits = Math.max(1, Number(html.find("#ch-rec").val()) || 1);
          const protocol = String(html.find("#ch-proto").val() || "classic");
          let secondaryLineage = "";

          if (protocol === "chimeric") {
            const check = validateChimericSpliceSelection({
              vault: cur.vault,
              primaryBatchId: batchId,
              primaryLineage: lineage,
              secondaryBatchId: String(html.find("#ch-sec-batch").val() || ""),
              secondaryLineage: String(html.find("#ch-sec").val() || ""),
              sets
            });
            if (!check.ok) {
              ui.notifications.warn(check.error);
              return false;
            }
            lineage = check.primaryLineage;
            secondaryLineage = check.secondaryLineage;
            sets = check.totalSets;
            for (const c of check.consume) {
              cur = consumeVaultUnits(cur, c.id, c.qty).state;
            }
          } else if (batchId) {
            const b = cur.vault.find(x => x.id === batchId);
            if (b) {
              lineage = b.lineage;
              sets = Math.min(sets, Number(b.qty) || 1);
              cur = consumeVaultUnits(cur, batchId, sets).state;
            }
          }
          const dpGain = Number(ASCENSION_PROTOCOLS[protocol]?.dpGain) || 0;
          const cohort = {
            id: foundry.utils.randomID(),
            name: String(html.find("#ch-name").val() || "Когорта").trim(),
            lineage, secondaryLineage, protocol, recruits, geneSets: sets,
            status: "queued", results: null, graduatedCount: 0, ts: Date.now()
          };
          cur.cohorts.unshift(cohort);
          const linLabel = secondaryLineage && secondaryLineage !== lineage
            ? `${getLineageMeta(lineage).label} + ${getLineageMeta(secondaryLineage).label}`
            : getLineageMeta(lineage).label;
          cur = pushApothecarionLog(cur, {
            kind: "cohort", tone: dpGain > 0 ? "warn" : "ok",
            title: `Сформирована когорта «${cohort.name}»`,
            text: `${recruits} рекрутов, ${sets} компл. (${linLabel})${dpGain > 0 ? ` · Очки Осквернения +${dpGain}` : ""}.`
          });
          const upd = { "system.apothecarion": cur };
          if (dpGain > 0) upd["system.defilement"] = (Number(sheet.actor.system?.defilement) || 0) + dpGain;
          await sheet.actor.update(upd);
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 490 }).render(true);
}

export function runCohortCycle(sheet, cohortId) {
  return withApoLock(sheet.actor, async () => {
    const diag = inspectShipApothecarion(sheet.actor);
    if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
    const chief = resolveChiefApothecary(sheet.actor);
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const idx = cur.cohorts.findIndex(c => c.id === cohortId);
    if (idx < 0) return;
    const cohort = cur.cohorts[idx];
    if (cohort.status === "completed") return ui.notifications.warn("Цикл этой когорты уже завершён.");
    const meta = getLineageMeta(cohort.lineage);
    const calc = calcOperationModifiers({
      protocolKey: cohort.protocol, age: 12,
      facility: diag.facility, qualityMod: diag.qualityMod,
      lineageRules: meta.rules, chiefBonus: chief.toolBonus
    });
    const done = resolveCohortRun(cohort, {
      medThreshold: chief.medInt + calc.medTotalMod,
      flThreshold:  chief.flAi + calc.flTotalMod
    });
    cur.cohorts[idx] = done;
    let next = cur;
    const r = done.results;
    const returnQty = (r.unusedSets || 0) + (r.salvagedSets || 0);
    if (returnQty > 0) {
      next = addVaultBatch(next, {
        lineage: done.lineage, secondaryLineage: done.secondaryLineage || "", kind: "organSet",
        generation: done.protocol === "primaris" ? "primaris" : "firstborn",
        source: done.protocol === "raptor" ? "newborn" : "legionary",
        maturity: "16-90", purity: "stable", qty: returnQty,
        note: `Возврат/спасение из когорты «${done.name}»`
      }).state;
    }
    const outcome = `Из ${r.total} рекрутов (${r.implanted} имплант.): выжили и стали Боевыми Братьями — ${r.survived} (погибло ${r.died}, отсев ${r.rejected}, возвращено компл. ${returnQty}).`;
    next = pushApothecarionLog(next, { kind: "cohort", tone: r.survived > 0 ? "ok" : "warn", title: `Выпуск когорты «${done.name}»`, text: outcome });
    await persistApoState(sheet, next);
    await postApoChat(sheet.actor, {
      title: `Апотекарион — Выпуск Когорты «${done.name}»`,
      subtitle: `${meta.label} · ${ASCENSION_PROTOCOLS[done.protocol]?.label || done.protocol}`,
      lines: [`Расчётный шанс прохождения цикла: <b>${r.passPct}%</b>`, `Отсев несовместимых: <b>${r.rejected}</b> · Имплантировано: <b>${r.implanted}</b>`],
      outcome, tone: r.survived > 0 ? "ok" : "bad"
    });
  });
}

export function graduateCohortBrother(sheet, cohortId) {
  return withApoLock(sheet.actor, async () => {
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const snapIdx = snap.cohorts.findIndex(x => x.id === cohortId);
    const c = snapIdx >= 0 ? snap.cohorts[snapIdx] : null;
    if (!c || !c.results?.survived) return ui.notifications.warn("В этой когорте нет выживших выпускников.");
    const alreadyGrad = Math.max(0, Number(c.graduatedCount) || 0);
    if (alreadyGrad >= c.results.survived) {
      return ui.notifications.warn(`Все ${c.results.survived} выживших выпускников когорты «${c.name}» уже оформлены как Акторы.`);
    }
    const fakeAsp = {
      name: `Брат #${alreadyGrad + 1} из «${c.name}»`,
      age: 18, lineage: c.lineage, secondaryLineage: c.secondaryLineage || "", protocol: c.protocol,
      lostOrgans: [], statPenalties: c.protocol === "raptor" ? { int: -5, fel: -5, wp: -10 } : {},
      corruption: ASCENSION_PROTOCOLS[c.protocol]?.corruptionGain || 0,
      loyaltySessions: 10,
      notes: `Выпускник когорты «${c.name}»`
    };
    const payload = buildAstartesActorData(fakeAsp, {
      shipName: sheet.actor.name,
      alignment: sheet.actor.system?.crewIsChaos ? "heretic" : "loyalist"
    });
    const created = await Actor.create(payload);
    if (!created) return;
    const fresh = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const idx = fresh.cohorts.findIndex(x => x.id === cohortId);
    try {
      if (idx < 0 || (Number(fresh.cohorts[idx].graduatedCount) || 0) !== alreadyGrad) {
        throw new Error("Состав когорты изменился во время выпуска.");
      }
      fresh.cohorts[idx] = { ...fresh.cohorts[idx], graduatedCount: alreadyGrad + 1 };
      await persistApoState(sheet, fresh);
    } catch (err) {
      await created.delete();
      throw err;
    }
    created.sheet?.render(true);
    ui.notifications.info(`Создан Актор Астартес: ${created.name} (${alreadyGrad + 1}/${c.results.survived})`);
  });
}

export function openAddFarmDialog(sheet) {
  const config = getApothecarionConfig();
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const progs = state.vault.filter(b => b.kind === "progenoid");
  const opts = [`<option value="">— без списания со склада —</option>`]
    .concat(progs.map(b => `<option value="${esc(b.id)}" data-lineage="${esc(b.lineage)}" data-qty="${b.qty}">${esc(getLineageMeta(b.lineage).label)} ×${b.qty}</option>`)).join("");
  new Dialog({
    title: "Заложить Ферму Геносемени (стр. 488)",
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">DoomBC Core (стр. 488): 10-летний цикл выращивания прогеноидов на клонах/аспирантах. По завершении удваивает прогеноиды (источник: Ферма R 2, выдержка 10–15 лет Poor.Q).</div>
      <label><span>Списать исходные прогеноиды со склада (опц.)</span><select id="fm-batch">${opts}</select></label>
      <div class="shx-apo-grid2">
        <label><span>Линия геносемени</span><select id="fm-lin">${lineageSelectOptions("XIII")}</select></label>
        <label><span>Исходных прогеноидов</span><input id="fm-qty" type="number" min="1" max="100" value="2"/></label>
      </div>
      ${config.shipApothecarionPrimaris ? `<label><span>Поколение</span><select id="fm-gen"><option value="firstborn">Перворождённый</option><option value="primaris">Примарис</option></select></label>` : ""}
    </div>`,
    render: (html) => {
      const sync = () => {
        const $sel = html.find("#fm-batch option:selected");
        const batchId = String(html.find("#fm-batch").val() || "");
        const lin = String($sel.data("lineage") || "");
        const qty = Number($sel.data("qty")) || 0;
        const $lin = html.find("#fm-lin");
        if (batchId && lin) {
          $lin.val(lin).prop("disabled", true);
          if (qty > 0) {
            const $qty = html.find("#fm-qty");
            $qty.attr("max", qty);
            if ((Number($qty.val()) || 1) > qty) $qty.val(qty);
          }
        } else {
          $lin.prop("disabled", false);
          html.find("#fm-qty").attr("max", 100);
        }
      };
      html.find("#fm-batch").on("change", sync);
      sync();
    },
    buttons: {
      ok: {
        icon: '<i class="fas fa-seedling"></i>', label: "Запустить цикл",
        callback: (html) => withApoLock(sheet.actor, async () => {
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const batchId = String(html.find("#fm-batch").val() || "");
          let lineage = String(html.find("#fm-lin").val() || "XIII");
          let qty = Math.max(1, Number(html.find("#fm-qty").val()) || 1);
          let generation = config.shipApothecarionPrimaris ? String(html.find("#fm-gen").val() || "firstborn") : "firstborn";
          let purity = "stable";
          if (batchId) {
            const b = cur.vault.find(x => x.id === batchId);
            if (b) {
              lineage = b.lineage; generation = b.generation; purity = b.purity;
              qty = Math.min(qty, Number(b.qty) || 1);
              cur = consumeVaultUnits(cur, batchId, qty).state;
            }
          }
          cur.farms.unshift({
            id: foundry.utils.randomID(), lineage, generation, purity,
            seedsIn: qty, cyclesDone: 0, lastYield: 0, status: "growing", ts: Date.now()
          });
          cur = pushApothecarionLog(cur, {
            kind: "farm", tone: "ok",
            title: "Заложена Ферма Геносемени",
            text: `${getLineageMeta(lineage).label} — заложено ${qty} прогеноид(ов) на 10-летний цикл.`
          });
          await persistApoState(sheet, cur);
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }).render(true);
}

export function runHarvestFarm(sheet, farmId) {
  return withApoLock(sheet.actor, async () => {
    const diag = inspectShipApothecarion(sheet.actor);
    if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
    const chief = resolveChiefApothecary(sheet.actor);
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const snapFarm = snap.farms.find(f => f.id === farmId);
    if (!snapFarm) return;
    if (snapFarm.status === "destroyed" || (Number(snapFarm.seedsIn) || 0) <= 0) {
      return ui.notifications.warn("Эта Ферма Геносемени уничтожена (исходный материал потерян) — заложите новую партию.");
    }
    const meta = getLineageMeta(snapFarm.lineage);
    const thr = chief.flAi + diag.flCondMod;
    const roll = await (new Roll("1d100")).evaluate();
    let next = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const idx = next.farms.findIndex(f => f.id === farmId);
    if (idx < 0) return;
    const farm = next.farms[idx];
    const res = harvestGeneFarm(farm, { rollVal: roll.total, threshold: thr, unnatural: chief.unnaturalInt || 0 });
    if (res.blocked) {
      return ui.notifications.warn("Ферма Геносемени уже уничтожена.");
    }
    next.farms[idx] = res.farm;
    if (res.batchSpec) next = addVaultBatch(next, res.batchSpec).state;
    const outcome = res.produced > 0
      ? `Собрано +${res.produced} прогеноид(ов) (${meta.label}, Ферма R 2, Poor.Q) → помещено в Генный Свод!`
      : (res.destroyed
        ? "Цикл провалился критически — все прогеноиды партии потеряны, ферма уничтожена."
        : "Неудачный цикл (0 прироста при малой закладке), но исходный материал не уничтожен критически.");
    next = pushApothecarionLog(next, { kind: "farm", tone: res.produced > 0 ? "ok" : "bad", title: `Урожай Фермы: ${meta.label}`, text: outcome });
    await persistApoState(sheet, next);
    await postApoChat(sheet.actor, {
      title: "Апотекарион — Сбор Фермы Геносемени (10 лет)",
      subtitle: meta.label,
      lines: [`FL (Astartes Implants)+0 + условия: <b>${roll.total}</b> / предел <b>${thr}</b>`, `Вложено прогеноидов: <b>${farm.seedsIn}</b>`],
      outcome, tone: res.produced > 0 ? "ok" : "bad", rolls: [roll]
    });
  });
}
