// module/sheets/ship/apothecarion-ops-vault.mjs
// Диалоги и операции Генного Свода Корабельного Апотекариона.

import {
  PROGENOID_KINDS,
  PROGENOID_GENERATIONS,
  PROGENOID_SOURCES,
  PROGENOID_MATURITY,
  PROGENOID_PURITY,
  GENE_SEED_ORGANS,
  PRIMARIS_GENE_ORGANS,
  GENE_ORGAN_BY_ID,
  getLineageMeta,
  getProgenoidTradeStats
} from "../../constants/ship-apothecarion.mjs";
import {
  getApothecarionConfig,
  inspectShipApothecarion,
  resolveChiefApothecary,
  normalizeApothecarionState,
  pushApothecarionLog,
  addVaultBatch,
  consumeVaultUnits,
  cultivateProgenoid,
  cleanseVaultBatch,
  degradeStasisVault,
  buildCargoPayloadFromBatch,
  buildBatchFromCargoItem
} from "../../helpers/ship-apothecarion.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { SGN, withApoLock, persistApoState, postApoChat, lineageSelectOptions } from "./apothecarion-ops-shared.mjs";

export function openAddVaultDialog(sheet) {
  const config = getApothecarionConfig();
  const kindOpts = Object.values(PROGENOID_KINDS).map(k => `<option value="${k.key}">${esc(k.label)}</option>`).join("");
  const genOpts = Object.values(PROGENOID_GENERATIONS)
    .filter(g => g.key !== "primaris" || config.shipApothecarionPrimaris)
    .map(g => `<option value="${g.key}">${esc(g.label)}</option>`).join("");
  const srcOpts = Object.values(PROGENOID_SOURCES).map(s => `<option value="${s.key}"${s.key === "legionary" ? " selected" : ""}>${esc(s.label)} (R ${s.rarity})</option>`).join("");
  const matOpts = Object.values(PROGENOID_MATURITY).map(m => `<option value="${m.key}"${m.key === "16-90" ? " selected" : ""}>${esc(m.label)}</option>`).join("");
  const purOpts = Object.values(PROGENOID_PURITY)
    .filter(p => !p.tainted || config.shipApothecarionHeresy)
    .map(p => `<option value="${p.key}"${p.key === "stable" ? " selected" : ""}>${esc(p.label)} (${SGN(p.mod)})</option>`).join("");
  const allOrgans = [...GENE_SEED_ORGANS, ...(config.shipApothecarionPrimaris ? PRIMARIS_GENE_ORGANS : [])];
  const orgOpts = allOrgans.map(o => `<option value="${o.id}">${esc(`${o.n}. ${o.name}`)}</option>`).join("");

  new Dialog({
    title: "Генный Свод — добавить геносемя",
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-grid2">
        <label><span>Формат образца</span><select id="av-kind">${kindOpts}</select></label>
        <label><span>Поколение</span><select id="av-gen">${genOpts}</select></label>
      </div>
      <label><span>Легион / Орден / Варбанда</span><select id="av-lin">${lineageSelectOptions("XIII")}</select></label>
      ${config.shipApothecarionHeresy ? `<label><span>Примесная линия (химера, опц.)</span><select id="av-sec"><option value="">— чистая линия —</option>${lineageSelectOptions("")}</select></label>` : ""}
      <label id="av-org-wrap" style="display:none;"><span>Конкретный орган</span><select id="av-org">${orgOpts}</select></label>
      <div class="shx-apo-grid2">
        <label><span>Источник (стр. 488)</span><select id="av-src">${srcOpts}</select></label>
        <label><span>Выдержка (качество)</span><select id="av-mat">${matOpts}</select></label>
      </div>
      <div class="shx-apo-grid2">
        <label><span>Чистота образца</span><select id="av-pur">${purOpts}</select></label>
        <label><span>Количество (ед.)</span><input id="av-qty" type="number" min="1" max="500" value="1"/></label>
      </div>
      <label><span>Происхождение / заметка</span><input id="av-note" type="text" placeholder="напр. Трофей, X рота, Десятина..."/></label>
    </div>`,
    render: (html) => {
      const toggleOrg = () => html.find("#av-org-wrap").toggle(html.find("#av-kind").val() === "singleOrgan");
      html.find("#av-kind").on("change", toggleOrg);
      toggleOrg();
    },
    buttons: {
      add: {
        icon: '<i class="fas fa-vial"></i>', label: "Поместить в Свод",
        callback: (html) => withApoLock(sheet.actor, async () => {
          const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const entry = {
            kind: html.find("#av-kind").val(),
            generation: html.find("#av-gen").val(),
            lineage: html.find("#av-lin").val(),
            secondaryLineage: (() => {
              const sec = config.shipApothecarionHeresy ? String(html.find("#av-sec").val() || "") : "";
              return sec && sec !== html.find("#av-lin").val() ? sec : "";
            })(),
            organId: html.find("#av-kind").val() === "singleOrgan" ? html.find("#av-org").val() : "",
            source: html.find("#av-src").val(),
            maturity: html.find("#av-mat").val(),
            purity: html.find("#av-pur").val(),
            qty: Math.max(1, Number(html.find("#av-qty").val()) || 1),
            note: String(html.find("#av-note").val() || "").trim()
          };
          const { state, batch } = addVaultBatch(cur, entry);
          const meta = getLineageMeta(batch.lineage);
          const logged = pushApothecarionLog(state, {
            kind: "vault", tone: "ok",
            title: "Закладка в Генный Свод",
            text: `${PROGENOID_KINDS[batch.kind]?.short || "Образец"} ×${entry.qty} — ${meta.label} (${PROGENOID_PURITY[batch.purity]?.label || batch.purity}).`
          });
          await persistApoState(sheet, logged);
          ui.notifications.info(`Закладка в Генный Свод: ${meta.label} ×${entry.qty}.`);
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "add"
  }, { width: 480 }).render(true);
}

export async function runCultivateBatch(sheet, batchId) {
  const config = getApothecarionConfig();
  const diag = inspectShipApothecarion(sheet.actor, config);
  if (!diag.operational) return ui.notifications.warn("Апотекарион повреждён или обесточен — культивация невозможна.");
  const chief = resolveChiefApothecary(sheet.actor);
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const batch = state.vault.find(b => b.id === batchId);
  if (!batch || batch.kind !== "progenoid") return;

  const meta = getLineageMeta(batch.lineage);
  const pur = PROGENOID_PURITY[batch.purity] || PROGENOID_PURITY.stable;
  const ignoreTaint = chief.isConsortium || meta.rules.taintedNoPenalty;
  const purMod = (pur.tainted && ignoreTaint) ? 0 : pur.mod;
  const baseThr = chief.flAi + diag.flCondMod + purMod;

  new Dialog({
    title: `Культивация прогеноида — ${meta.label}`,
    content: `<div class="shx-apo-dlg">
      <div class="shx-apo-note">DoomBC Core (стр. 485): <b>8 смен работы</b>, тест <b>For.Lore (Astartes Implants)+0</b> + условия (${SGN(diag.flCondMod)})${purMod ? `, чистота (${SGN(purMod)})` : ""}.
      Успех — готовый комплект из ${batch.generation === "primaris" ? 22 : 19} органов. Провал — Провалы случайных зигот уничтожаются, выжившие можно дорастить повторно.</div>
      <div class="shx-apo-grid2">
        <label><span>Предел FL (Astartes Implants)</span><input id="cu-thr" type="number" value="${baseThr}"/></label>
        <label><span>Доп. модификатор ГМа</span><input id="cu-mod" type="number" value="0"/></label>
      </div>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-flask"></i>', label: "Вырастить комплект",
        callback: (html) => withApoLock(sheet.actor, async () => {
          const thr = (Number(html.find("#cu-thr").val()) || 0) + (Number(html.find("#cu-mod").val()) || 0);
          const roll = await (new Roll("1d100")).evaluate();
          const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          const res = cultivateProgenoid(cur, batchId, { rollVal: roll.total, threshold: thr, unnatural: chief.unnaturalInt || 0 });
          if (!res.ok) return ui.notifications.warn(res.error);
          const lostNames = res.lostOrgans.map(id => GENE_ORGAN_BY_ID[id]?.name || id);
          const outText = res.success
            ? `Успех (${res.test.deg} усп.): выращен готовый комплект органов (${meta.label})!`
            : `Провал (${res.test.deg} пров.): потеряны зиготы (${lostNames.join(", ") || "—"}). Выжившие возвращены в Свод.`;
          const logged = pushApothecarionLog(res.state, {
            kind: "cultivate", tone: res.success ? "ok" : "warn",
            title: `Культивация: ${meta.label}`, text: outText
          });
          await persistApoState(sheet, logged);
          await postApoChat(sheet.actor, {
            title: "Апотекарион — Культивация Геносемени",
            subtitle: `${meta.label} (${PROGENOID_GENERATIONS[batch.generation]?.short || "Перворожд."})`,
            lines: [
              `Тест FL (Astartes Implants): <b>1d100 = ${roll.total}</b> при пределе <b>${thr}</b>`,
              chief.assigned ? `Апотекарий: <b>${esc(chief.name)}</b>` : "Дежурные медики отсека"
            ],
            outcome: outText, tone: res.success ? "ok" : "bad", rolls: [roll]
          });
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }).render(true);
}

export function runCloneProgenoid(sheet, batchId) {
  return withApoLock(sheet.actor, async () => {
    const config = getApothecarionConfig();
    const diag = inspectShipApothecarion(sheet.actor, config);
    if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
    const chief = resolveChiefApothecary(sheet.actor);
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const initialBatch = snap.vault.find(b => b.id === batchId);
    if (!initialBatch || initialBatch.kind !== "progenoid") return;
    const meta = getLineageMeta(initialBatch.lineage);
    const thr = chief.flAi + diag.flCondMod - 10;
    const roll = await (new Roll("1d100")).evaluate();
    const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
    let next = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const batch = next.vault.find(b => b.id === batchId);
    if (!batch || batch.kind !== "progenoid") return;
    let outcome = "";
    if (test.success) {
      const qty = test.critSuccess ? 2 : 1;
      const added = addVaultBatch(next, {
        ...batch, id: undefined, qty, source: "farm", maturity: "10-15",
        note: `Клонировано из ${meta.label}`
      });
      next = added.state;
      outcome = `Успех (${test.deg} усп.): клонировано +${qty} прогеноид(а) (источник: Ферма, Poor.Q).`;
    } else {
      outcome = `Провал (${test.deg} пров.): клонирование зиготы сорвалось, исходный прогеноид сохранён.`;
    }
    next = pushApothecarionLog(next, { kind: "clone", tone: test.success ? "ok" : "warn", title: `Клонирование: ${meta.label}`, text: outcome });
    await persistApoState(sheet, next);
    await postApoChat(sheet.actor, {
      title: "Апотекарион — Клонирование Прогеноида (стр. 485)",
      subtitle: meta.label,
      lines: [`FL (Astartes Implants)−10 + условия: <b>${roll.total}</b> / предел <b>${thr}</b>`],
      outcome, tone: test.success ? "ok" : "bad", rolls: [roll]
    });
  });
}

export function runAssessBatch(sheet, batchId) {
  return withApoLock(sheet.actor, async () => {
    const diag = inspectShipApothecarion(sheet.actor);
    if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
    const chief = resolveChiefApothecary(sheet.actor);
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const initialBatch = snap.vault.find(b => b.id === batchId);
    if (!initialBatch) return;
    const meta = getLineageMeta(initialBatch.lineage);
    const trade = getProgenoidTradeStats(initialBatch.source, initialBatch.maturity, initialBatch.generation);
    const thr = chief.flAi + 20 + diag.flCondMod;
    const roll = await (new Roll("1d100")).evaluate();
    const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
    let next = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    if (test.success) {
      const b = next.vault.find(x => x.id === batchId);
      if (b) b.assessed = true;
    }
    const outcome = test.success
      ? `Экспертиза подтверждена: ${trade.sourceLabel} (R ${trade.rarity}), выдержка ${trade.maturityLabel} (${trade.qualityLabel}).`
      : "Анализ не дал точной датировки выдержки (повторите позже).";
    next = pushApothecarionLog(next, { kind: "assess", tone: test.success ? "ok" : "warn", title: `Оценка: ${meta.label}`, text: outcome });
    await persistApoState(sheet, next);
    await postApoChat(sheet.actor, {
      title: "Апотекарион — Экспертиза Геносемени (стр. 488)",
      subtitle: meta.label,
      lines: [`For.Lore (Astartes Implants)+20 + условия: <b>${roll.total}</b> / предел <b>${thr}</b>`],
      outcome, tone: test.success ? "ok" : "bad", rolls: [roll]
    });
  });
}

export function runCleanseBatch(sheet, batchId) {
  return withApoLock(sheet.actor, async () => {
    const diag = inspectShipApothecarion(sheet.actor);
    if (!diag.canCleanse) return ui.notifications.warn("Для очистки геносемени нужна Лаборатория Биологис или Апотекарион Best.Q.");
    const chief = resolveChiefApothecary(sheet.actor);
    const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const initialBatch = snap.vault.find(b => b.id === batchId);
    if (!initialBatch) return;
    const meta = getLineageMeta(initialBatch.lineage);
    const thr = chief.flAi + diag.flCondMod - 10 + (chief.isBiologis ? 10 : 0);
    const roll = await (new Roll("1d100")).evaluate();
    const fresh = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const res = cleanseVaultBatch(fresh, batchId, { rollVal: roll.total, threshold: thr, unnatural: chief.unnaturalInt || 0 });
    if (!res.ok) return ui.notifications.warn(res.error);
    const outcome = res.success
      ? `Очистка успешна! Новая чистота: ${PROGENOID_PURITY[res.newPurity]?.label || res.newPurity}.`
      : res.destroyed
        ? "Критический провал! 1 единица образца необратимо разрушена в процессе очистки."
        : "Провал: чистота образца не изменилась.";
    const logged = pushApothecarionLog(res.state, { kind: "cleanse", tone: res.success ? "ok" : "bad", title: `Очистка: ${meta.label}`, text: outcome });
    await persistApoState(sheet, logged);
    await postApoChat(sheet.actor, {
      title: "Апотекарион — Очистка и стабилизация Геносемени",
      subtitle: meta.label,
      lines: [`FL (Astartes Implants)−10 + условия: <b>${roll.total}</b> / предел <b>${thr}</b>`],
      outcome, tone: res.success ? "ok" : "bad", rolls: [roll]
    });
  });
}

export async function runMoveBatchToCargo(sheet, batchId) {
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const batch = state.vault.find(b => b.id === batchId);
  if (!batch) return;
  const maxQ = Math.max(1, Number(batch.qty) || 1);
  const moveQty = (qty) => withApoLock(sheet.actor, async () => {
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const taken = consumeVaultUnits(cur, batchId, qty);
    if (!taken.ok) return;
    const cargoData = buildCargoPayloadFromBatch(taken.consumed, qty);
    const [cargo] = await sheet.actor.createEmbeddedDocuments("Item", [cargoData]);
    if (!cargo) throw new Error("Создание груза отменено.");
    const fresh = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const applied = consumeVaultUnits(fresh, batchId, qty);
    if (!applied.ok) {
      await cargo.delete();
      return ui.notifications.warn("Партия изменилась во время переноса.");
    }
    const baseState = applied.state;
    const logged = pushApothecarionLog(baseState, {
      kind: "cargo", tone: "ok",
      title: "Перевод в Трюм",
      text: `${cargoData.name} ×${qty} перенесён на вкладку «Трюм» для перевозки/торговли.`
    });
    try { await persistApoState(sheet, logged); }
    catch (err) {
      await cargo.delete();
      throw err;
    }
    ui.notifications.info(`В Трюм перенесён стазис-контейнер ×${qty}.`);
  });
  if (maxQ === 1) return moveQty(1);
  new Dialog({
    title: "Перенести в Трюм (стазис-контейнер)",
    content: `<div class="shx-apo-dlg"><label><span>Количество (из ${maxQ})</span><input id="mv-qty" type="number" min="1" max="${maxQ}" value="1"/></label></div>`,
    buttons: {
      ok: { icon: '<i class="fas fa-box"></i>', label: "В Трюм", callback: html => moveQty(Math.max(1, Math.min(maxQ, Number(html.find("#mv-qty").val()) || 1))) },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }).render(true);
}

export function runImportCargoToVault(sheet, itemId) {
  return withApoLock(sheet.actor, async () => {
    const item = sheet.actor.items.get(itemId);
    const spec = buildBatchFromCargoItem(item);
    if (!item || !spec) return;
    const original = item.toObject();
    await item.delete();
    if (sheet.actor.items.has(itemId)) throw new Error("Удаление груза отменено.");
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const { state, batch } = addVaultBatch(cur, spec);
    const logged = pushApothecarionLog(state, {
      kind: "cargo", tone: "ok",
      title: "Загрузка из Трюма",
      text: `${getLineageMeta(batch.lineage).label} ×${spec.qty} возвращено в Генный Свод.`
    });
    try { await persistApoState(sheet, logged); }
    catch (err) {
      if (!sheet.actor.items.has(itemId)) {
        await sheet.actor.createEmbeddedDocuments("Item", [original], { keepId: true, renderSheet: false });
      }
      throw err;
    }
    ui.notifications.info(`Загружено в Генный Свод: ×${spec.qty}.`);
  });
}

export async function runStasisDegradeTick(sheet) {
  const snap = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  if (!snap.vault.length) return ui.notifications.info("Генный Свод пуст.");
  const ok = await Dialog.confirm({
    title: "Деградация стазиса (>24 ч без питания)",
    content: "<p>По правилам DoomBC (стр. 485), 24 часа вне работающего стазиса портят прогеноиды. Понизить чистоту всех партий в Своде на 1 ступень (осквернённые потеряют по 1 ед.)?</p>"
  });
  if (!ok) return;
  return withApoLock(sheet.actor, async () => {
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    if (!cur.vault.length) return;
    const res = degradeStasisVault(cur);
    const text = `Авария стазиса: деградировало ${res.degraded} ед., безвозвратно потеряно ${res.lost} ед.`;
    const logged = pushApothecarionLog(res.state, { kind: "alarm", tone: "bad", title: "Сбой стазиса", text });
    await persistApoState(sheet, logged);
    await postApoChat(sheet.actor, { title: "Апотекарион — Сбой Стазис-хранилища", outcome: text, tone: "bad" });
  });
}
