// module/sheets/ship/apothecarion-ops.mjs
// Диалоги и операции Генного Свода, Когорт/Ферм и Операционного Стола Апотекариона.
import {
  PROGENOID_KINDS,
  PROGENOID_GENERATIONS,
  PROGENOID_SOURCES,
  PROGENOID_MATURITY,
  PROGENOID_PURITY,
  ASCENSION_PROTOCOLS,
  GENE_SEED_ORGANS,
  PRIMARIS_GENE_ORGANS,
  GENE_ORGAN_BY_ID,
  allGeneseedLineages,
  getLineageMeta,
  getProgenoidTradeStats,
  calcOperationModifiers
} from "../../constants/ship-apothecarion.mjs";
import { SUBRACE_DATA } from "../../constants/races.mjs";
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
  cultivateProgenoid,
  cleanseVaultBatch,
  degradeStasisVault,
  buildCargoPayloadFromBatch,
  buildBatchFromCargoItem,
  resolveCohortRun,
  harvestGeneFarm,
  buildAstartesActorData,
  evaluateRubiconOperation,
  evaluateProgenoidExtraction
} from "../../helpers/ship-apothecarion.mjs";
import { betcherSpitData } from "../../helpers/physiology.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

const SGN = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function persistApoState(sheet, nextState) {
  await sheet.actor.update({ "system.apothecarion": nextState });
}

export async function postApoChat(shipActor, { title, subtitle = "", lines = [], outcome = "", tone = "ok", rolls = [] } = {}) {
  const cls = tone === "bad" ? "roll-failure" : "roll-success";
  const bodyLines = lines.map(l => `<div class="roll-threshold">${l}</div>`).join("");
  const html = `<div class="wh-roll-result">
    <div class="roll-header">${esc(title)}</div>
    ${subtitle ? `<div class="roll-threshold"><b>${esc(subtitle)}</b></div>` : ""}
    ${bodyLines}
    ${outcome ? `<div class="roll-outcome"><span class="${cls}">${esc(outcome)}</span></div>` : ""}
  </div>`;
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: shipActor }),
    content: html,
    rolls,
    sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, chatMode()));
}

export function lineageSelectOptions(selected = "XIII") {
  return allGeneseedLineages().map(l =>
    `<option value="${esc(l.key)}"${l.key === selected ? " selected" : ""}>${esc(l.label)}</option>`
  ).join("");
}

/** Диалог выбора Актора из мира (для поста Главного Апотекария или Операционного стола). */
export function openActorPickerDialog(sheet, { title, filterFn, emptyMsg, onPick }) {
  const list = [...(game.actors || [])].filter(a => a.id !== sheet.actor.id && (!filterFn || filterFn(a)))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  if (!list.length) return ui.notifications.warn(emptyMsg || "В мире нет подходящих актёров.");
  const opts = list.map(a => `<option value="${esc(a.uuid)}">${esc(a.name)}${a.system?.race === "astartes" ? " (Астартес)" : ""}</option>`).join("");
  new Dialog({
    title,
    content: `<div class="shx-apo-dlg"><label><span>Актор</span><select id="apo-pick-actor">${opts}</select></label></div>`,
    buttons: {
      ok: {
        icon: '<i class="fas fa-check"></i>', label: "Назначить",
        callback: async (html) => {
          const uuid = String(html.find("#apo-pick-actor").val() || "");
          if (uuid) await onPick(uuid);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }).render(true);
}

// ═══════════════════════════════════════════════════════════════════════════
//  ГЕННЫЙ СВОД
// ═══════════════════════════════════════════════════════════════════════════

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
        callback: async (html) => {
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
        }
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
        callback: async (html) => {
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
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }).render(true);
}

export async function runCloneProgenoid(sheet, batchId) {
  const config = getApothecarionConfig();
  const diag = inspectShipApothecarion(sheet.actor, config);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const chief = resolveChiefApothecary(sheet.actor);
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const batch = state.vault.find(b => b.id === batchId);
  if (!batch || batch.kind !== "progenoid") return;
  const meta = getLineageMeta(batch.lineage);
  const thr = chief.flAi + diag.flCondMod - 10;
  const roll = await (new Roll("1d100")).evaluate();
  const test = evalTest(roll.total, thr);
  let next = state;
  let outcome = "";
  if (test.success) {
    const qty = test.critSuccess ? 2 : 1;
    const added = addVaultBatch(state, {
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
}

export async function runAssessBatch(sheet, batchId) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const chief = resolveChiefApothecary(sheet.actor);
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const batch = state.vault.find(b => b.id === batchId);
  if (!batch) return;
  const meta = getLineageMeta(batch.lineage);
  const trade = getProgenoidTradeStats(batch.source, batch.maturity, batch.generation);
  const thr = chief.flAi + 20 + diag.flCondMod;
  const roll = await (new Roll("1d100")).evaluate();
  const test = evalTest(roll.total, thr);
  let next = state;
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
}

export async function runCleanseBatch(sheet, batchId) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.canCleanse) return ui.notifications.warn("Для очистки геносемени нужна Лаборатория Биологис или Апотекарион Best.Q.");
  const chief = resolveChiefApothecary(sheet.actor);
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const batch = state.vault.find(b => b.id === batchId);
  if (!batch) return;
  const meta = getLineageMeta(batch.lineage);
  const thr = chief.flAi + diag.flCondMod - 10 + (chief.isBiologis ? 10 : 0);
  const roll = await (new Roll("1d100")).evaluate();
  const res = cleanseVaultBatch(state, batchId, { rollVal: roll.total, threshold: thr, unnatural: chief.unnaturalInt || 0 });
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
}

export async function runMoveBatchToCargo(sheet, batchId) {
  const state = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const batch = state.vault.find(b => b.id === batchId);
  if (!batch) return;
  const maxQ = Math.max(1, Number(batch.qty) || 1);
  const moveQty = async (qty) => {
    const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
    const taken = consumeVaultUnits(cur, batchId, qty);
    if (!taken.ok) return;
    const cargoData = buildCargoPayloadFromBatch(taken.consumed, qty);
    await sheet.actor.createEmbeddedDocuments("Item", [cargoData]);
    const logged = pushApothecarionLog(taken.state, {
      kind: "cargo", tone: "ok",
      title: "Перевод в Трюм",
      text: `${cargoData.name} ×${qty} перенесён на вкладку «Трюм» для перевозки/торговли.`
    });
    await persistApoState(sheet, logged);
    ui.notifications.info(`В Трюм перенесён стазис-контейнер ×${qty}.`);
  };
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

export async function runImportCargoToVault(sheet, itemId) {
  const item = sheet.actor.items.get(itemId);
  const spec = buildBatchFromCargoItem(item);
  if (!item || !spec) return;
  const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const { state, batch } = addVaultBatch(cur, spec);
  await item.delete();
  const logged = pushApothecarionLog(state, {
    kind: "cargo", tone: "ok",
    title: "Загрузка из Трюма",
    text: `${getLineageMeta(batch.lineage).label} ×${spec.qty} возвращено в Генный Свод.`
  });
  await persistApoState(sheet, logged);
  ui.notifications.info(`Загружено в Генный Свод: ×${spec.qty}.`);
}

export async function runStasisDegradeTick(sheet) {
  const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  if (!cur.vault.length) return ui.notifications.info("Генный Свод пуст.");
  const ok = await Dialog.confirm({
    title: "Деградация стазиса (>24 ч без питания)",
    content: "<p>По правилам DoomBC (стр. 485), 24 часа вне работающего стазиса портят прогеноиды. Понизить чистоту всех партий в Своде на 1 ступень (осквернённые потеряют по 1 ед.)?</p>"
  });
  if (!ok) return;
  const res = degradeStasisVault(cur);
  const text = `Авария стазиса: деградировало ${res.degraded} ед., безвозвратно потеряно ${res.lost} ед.`;
  const logged = pushApothecarionLog(res.state, { kind: "alarm", tone: "bad", title: "Сбой стазиса", text });
  await persistApoState(sheet, logged);
  await postApoChat(sheet.actor, { title: "Апотекарион — Сбой Стазис-хранилища", outcome: text, tone: "bad" });
}

// ═══════════════════════════════════════════════════════════════════════════
//  КОГОРТЫ РЕКРУТОВ И ФЕРМЫ ГЕНОСЕМЕНИ
// ═══════════════════════════════════════════════════════════════════════════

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
          // Свободный режим ГМа (без склада): всё равно запрещаем тот же самый легион.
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
        callback: async (html) => {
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
          await persistApoState(sheet, cur);
          if (dpGain > 0) {
            const nextDp = (Number(sheet.actor.system?.defilement) || 0) + dpGain;
            await sheet.actor.update({ "system.defilement": nextDp });
          }
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 490 }).render(true);
}

export async function runCohortCycle(sheet, cohortId) {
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
}

export async function graduateCohortBrother(sheet, cohortId) {
  const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const idx = cur.cohorts.findIndex(x => x.id === cohortId);
  const c = idx >= 0 ? cur.cohorts[idx] : null;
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
  cur.cohorts[idx] = { ...c, graduatedCount: alreadyGrad + 1 };
  await persistApoState(sheet, cur);
  created.sheet?.render(true);
  ui.notifications.info(`Создан Актор Астартес: ${created.name} (${alreadyGrad + 1}/${c.results.survived})`);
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
        callback: async (html) => {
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
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }).render(true);
}

export async function runHarvestFarm(sheet, farmId) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.operational) return ui.notifications.warn("Апотекарион не работает.");
  const chief = resolveChiefApothecary(sheet.actor);
  const cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
  const idx = cur.farms.findIndex(f => f.id === farmId);
  if (idx < 0) return;
  const farm = cur.farms[idx];
  const meta = getLineageMeta(farm.lineage);
  const thr = chief.flAi + diag.flCondMod;
  const roll = await (new Roll("1d100")).evaluate();
  const res = harvestGeneFarm(farm, { rollVal: roll.total, threshold: thr, unnatural: chief.unnaturalInt || 0 });
  cur.farms[idx] = res.farm;
  let next = cur;
  if (res.batchSpec) next = addVaultBatch(next, res.batchSpec).state;
  const outcome = res.produced > 0
    ? `Собрано +${res.produced} прогеноид(ов) (${meta.label}, Ферма R 2, Poor.Q) → помещено в Генный Свод!`
    : "Цикл провалился критически — все прогеноиды партии потеряны.";
  next = pushApothecarionLog(next, { kind: "farm", tone: res.produced > 0 ? "ok" : "bad", title: `Урожай Фермы: ${meta.label}`, text: outcome });
  await persistApoState(sheet, next);
  await postApoChat(sheet.actor, {
    title: "Апотекарион — Сбор Фермы Геносемени (10 лет)",
    subtitle: meta.label,
    lines: [`FL (Astartes Implants)+0 + условия: <b>${roll.total}</b> / предел <b>${thr}</b>`, `Вложено прогеноидов: <b>${farm.seedsIn}</b>`],
    outcome, tone: res.produced > 0 ? "ok" : "bad", rolls: [roll]
  });
}

// ═══════════════════════════════════════════════════════════════════════════
//  ОПЕРАЦИОННЫЙ СТОЛ (ДЕЙСТВУЮЩИЕ АСТАРТЕС)
// ═══════════════════════════════════════════════════════════════════════════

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
        callback: async (html) => {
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
        }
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
        callback: async (html) => {
          const organId = String(html.find("#ro-org").val() || "");
          const batchId = String(html.find("#ro-batch").val() || "");
          const thr = Number(html.find("#ro-thr").val()) || 0;
          const roll = await (new Roll("1d100")).evaluate();
          const test = evalTest(roll.total, thr, { unnatural: chief.unnaturalInt || 0 });
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          if (batchId) cur = consumeVaultUnits(cur, batchId, 1).state;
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
          cur = pushApothecarionLog(cur, { kind: "surgery", tone: test.success ? "ok" : "bad", title: `Пересадка: ${patient.name}`, text: outcome });
          await persistApoState(sheet, cur);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — Пересадка органа (${patient.name})`,
            subtitle: orgName,
            lines: [`Medicae: <b>${roll.total}</b> / предел <b>${thr}</b>`],
            outcome, tone: test.success ? "ok" : "bad", rolls: [roll]
          });
        }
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
        callback: async (html) => {
          const batchId = String(html.find("#cg-batch").val() || "");
          let lineage = String(html.find("#cg-lin").val() || defDonor);
          let cur = normalizeApothecarionState(sheet.actor.system?.apothecarion);
          if (batchId) {
            const b = cur.vault.find(x => x.id === batchId);
            if (!b) { ui.notifications.warn("Выбранная партия не найдена в Своде."); return false; }
            if (patientLineage && b.lineage === patientLineage) {
              ui.notifications.warn("Химерная подсадка требует геносемя другого легиона (отличного от линии пациента).");
              return false;
            }
            lineage = b.lineage;
            cur = consumeVaultUnits(cur, batchId, 1).state;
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
          cur = pushApothecarionLog(cur, { kind: "chimera", tone: test.success ? "ok" : "bad", title: `Химерная подсадка: ${patient.name}`, text: outcome });
          await persistApoState(sheet, cur);
          await postApoChat(sheet.actor, {
            title: `Апотекарион — Химерная подсадка (${patient.name})`,
            subtitle: `Донор: ${meta.label}`,
            lines: [`Medicae: <b>${roll.total}</b> / предел <b>${thr}</b>`, `Порча: <b>+${corRoll.total}</b>`],
            outcome, tone: test.success ? "ok" : "bad", rolls: [roll, corRoll]
          });
        }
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
        callback: async (html) => {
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
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ok"
  }, { width: 470 }).render(true);
}

export async function runSusanRevive(sheet) {
  const diag = inspectShipApothecarion(sheet.actor);
  if (!diag.operational) return ui.notifications.warn("Для вывода из Сус-ан анабиоза нужен исправный Апотекарион.");
  const patient = await resolvePatientActor(sheet);
  if (!patient) return ui.notifications.warn("Поместите Астартес на Операционный Стол.");
  const chief = resolveChiefApothecary(sheet.actor);
  const thr = chief.medInt + diag.medCondMod + chief.toolBonus - 40;
  const roll = await (new Roll("1d100")).evaluate();
  const test = evalTest(roll.total, thr);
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
        callback: async (html) => {
          const thr = (Number(html.find("#ic-thr").val()) || 0) + (Number(html.find("#ic-mod").val()) || 0);
          const lbl = String(html.find("#ic-lbl").val() || "Процедура").trim();
          const roll = await (new Roll("1d100")).evaluate();
          const test = evalTest(roll.total, thr);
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
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }).render(true);
}
