// module/apps/cyber-hack-console.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Консоль Взлома, Ноотеургии, Скрапкода, Техзорцизма и Перехвата Вокса.
//  Поддерживает как Техножрецов (Ноосфера, Нумерика, Скрапкод, Техзорцизм, Вокс),
//  так и обычных персонажей с Tech-Use / Security (Электронный взлом стр. 61,
//  Комм-Пиявка стр. 254, Ремонт Скрапкода стр. 388).
// ═════════════════════════════════════════════════════════════════════════════

import {
  ELECTRONIC_SECURITY_TIERS,
  HACK_METHOD_GROUPS,
  HACK_METHODS,
  SCRAPCODE_STATES
} from "../constants/noosphere-hacking.mjs";
import { HACK_GAME_TYPES } from "../constants/hacking-minigames.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { techIcon } from "../constants/tech-icons.mjs";
import { WhDialog } from "../helpers/dialog.mjs";
import { esc } from "../helpers/html.mjs";
import { _degWord, applyChatMode, chatMode } from "../helpers/utils.mjs";
import {
  computeActorCyberDefense,
  computeItemEffectiveWard,
  evaluateElectronicHack,
  evaluateOpposedCyberHack,
  isCyberEligibleItem,
  normalizeItemCyber
} from "../helpers/noosphere-hacking.mjs";
import {
  applyCyberItemPatch,
  collectNoosphereTargetActors
} from "../sheets/character/noosphere-actions.mjs";

function buildMethodOptionsHtml(defaultMethod, isTechpriest) {
  return HACK_METHOD_GROUPS.map(g => {
    const methods = Object.values(HACK_METHODS).filter(m => m.group === g.key);
    if (!methods.length) return "";
    const opts = methods.map(m => {
      const sel = m.key === defaultMethod ? "selected" : "";
      const tag = m.requiresTechpriest && !isTechpriest ? " [Техножрец]" : (m.cogCost ? ` (${m.variableX ? "X" : m.cogCost}⚙)` : "");
      return `<option value="${esc(m.key)}" ${sel}>${esc(m.label)}${esc(tag)}</option>`;
    }).join("");
    return `<optgroup label="${esc(g.label)}">${opts}</optgroup>`;
  }).join("");
}

function buildTargetItemsHtml(targetActor) {
  if (!targetActor) return `<option value="">— Нет выбранного актора (автономный объект) —</option>`;
  const items = [...(targetActor.items || [])].filter(isCyberEligibleItem);
  if (!items.length) return `<option value="">— У цели нет тех-предметов (целиться в актора) —</option>`;
  return [`<option value="">— В целом по цели / вокс-каналу —</option>`].concat(items.map(it => {
    const cy = normalizeItemCyber(it.system?.cyber);
    const bits = [];
    if (cy.infoWard > 0) bits.push(`Инф.${cy.infoWard}`);
    if (cy.noosphereLinked) bits.push("Ноосф.");
    if (cy.scrapcode.state !== "none") bits.push(SCRAPCODE_STATES[cy.scrapcode.state]?.short || "Скрапкод");
    if (cy.hacked.active) {
      const mShort = cy.hacked.mode === "hijacked" ? "Перехв." : (cy.hacked.mode === "suppressed" ? "Изол." : (cy.hacked.mode === "unlocked" ? "Взлом." : "Откл."));
      bits.push(mShort);
    }
    if (cy.electronicSecurity !== "none") bits.push(`Эл.${cy.electronicSecurity}`);
    const suffix = bits.length ? ` [${bits.join(" · ")}]` : "";
    return `<option value="${esc(it.id)}">${esc(it.name)}${esc(suffix)}</option>`;
  })).join("");
}

/** Открыть интерактивную Консоль Взлома и Кибервойны для актора. */
export function openCyberHackConsole(actor, { defaultMethod = "" } = {}) {
  if (!actor) return null;
  const atkDef = computeActorCyberDefense(actor);
  const initMethod = defaultMethod && HACK_METHODS[defaultMethod]
    ? defaultMethod
    : (atkDef.isTechpriest ? "numericaCurse" : "electronic");

  const targets = collectNoosphereTargetActors(actor);
  const targetedActor = targets.find(t => t.isTargeted && !t.isSelf) || targets.find(t => t.isTargeted) || null;
  const targetOpts = [`<option value="">— Автономный объект (замок / дверь / когитатор / вокс-канал) —</option>`]
    .concat(targets.map(t => {
      const sel = targetedActor && t.uuid === targetedActor.uuid ? "selected" : "";
      return `<option value="${esc(t.uuid)}" ${sel}>${esc(t.name)}</option>`;
    })).join("");

  const secOpts = ELECTRONIC_SECURITY_TIERS.map(t =>
    `<option value="${esc(t.key)}" ${t.key === "medium" ? "selected" : ""}>${esc(t.label)}</option>`
  ).join("");

  const isGM = Boolean(game.user?.isGM);
  const content = `<div class="cyh-dlg cyh-console">
    <div class="cyh-top-stats">
      <span>Tech-Use(I): <b>${atkDef.techUseTotal}</b></span>
      <span>Security(I): <b>${atkDef.securityTotal}</b></span>
      ${atkDef.isTechpriest ? `<span>⚙ <b>${Number(actor.system?.cognition?.value) || 0}/${Number(actor.system?.cognition?.max) || 0}</b></span>` : ""}
      ${atkDef.uplink.testMod ? `<span>Аплинк: <b>${atkDef.uplink.testMod > 0 ? "+" : ""}${atkDef.uplink.testMod}</b></span>` : ""}
    </div>

    <label><span>Метод взлома / кибервойны</span>
      <select id="cyh-method">${buildMethodOptionsHtml(initMethod, atkDef.isTechpriest)}</select>
    </label>
    <div class="cyh-hint" id="cyh-method-desc"></div>

    <div class="cyh-grid2">
      <label><span>Цель (токен / актор)</span><select id="cyh-actor">${targetOpts}</select></label>
      <label><span>Предмет цели (опц.)</span><select id="cyh-item"></select></label>
    </div>

    <div class="cyh-def-strip" id="cyh-def-strip"></div>

    <div class="cyh-grid2" id="cyh-sec-row">
      <label><span>Уровень электронной защиты</span><select id="cyh-sec">${secOpts}</select></label>
      <label><span>Название объекта / канала</span><input id="cyh-obj" type="text" placeholder="Электронный замок, вокс-частота..."/></label>
    </div>

    <div class="cyh-grid3">
      <label class="nsx-field" id="cyh-x-wrap" style="display:none"><span>Усиление X (⚙)</span><input id="cyh-x" type="number" min="1" max="10" value="1"/><small>Трата Когниции на усиление</small></label>
      <label class="nsx-field" id="cyh-ward-wrap"><span>Инфограждение цели</span><input id="cyh-ward" type="number" min="0" max="20" value="0"/><small>Авто-Успехи защиты узла (0 = нет)</small></label>
      <label class="nsx-field"><span>Доп. модификатор (±)</span><input id="cyh-mod" type="number" value="0"/><small>Ситуац. бонус/штраф ГМа</small></label>
      ${isGM ? `<label class="nsx-field"><span>Мини-игра (ГМ)</span><select id="cyh-minigame"><option value="auto">Автоподбор</option>${HACK_GAME_TYPES.map(g => `<option value="${esc(g.key)}">${esc(g.short)}</option>`).join("")}</select><small>Для кнопки «Мини-игра»</small></label>` : ""}
    </div>

    <div class="cyh-preview" id="cyh-preview"></div>
  </div>`;

  const dlg = new WhDialog({
    title: `Консоль Взлома — ${actor.name}`,
    content,
    render: (html) => {
      const root = html?.[0] ?? html;
      const q = (s) => root.querySelector(s);

      const resolveSelection = () => {
        const methodKey = q("#cyh-method").value;
        const method = HACK_METHODS[methodKey] || HACK_METHODS.electronic;
        const actorUuid = q("#cyh-actor").value;
        const targetActor = targets.find(t => t.uuid === actorUuid)?.actor || null;
        const itemId = q("#cyh-item").value;
        const targetItem = targetActor?.items?.get?.(itemId) || null;
        const secKey = q("#cyh-sec").value || "medium";
        const xVal = Math.max(1, parseInt(q("#cyh-x")?.value, 10) || 1);
        const manualWard = Math.max(0, parseInt(q("#cyh-ward")?.value, 10) || 0);
        const extraMod = parseInt(q("#cyh-mod")?.value, 10) || 0;
        return { methodKey, method, targetActor, targetItem, secKey, xVal, manualWard, extraMod };
      };

      const syncItems = () => {
        const actorUuid = q("#cyh-actor").value;
        const targetActor = targets.find(t => t.uuid === actorUuid)?.actor || null;
        q("#cyh-item").innerHTML = buildTargetItemsHtml(targetActor);
        if (targetActor) {
          const preferred = [...targetActor.items].find(i =>
            isCyberEligibleItem(i) && (normalizeItemCyber(i.system?.cyber).noosphereLinked || normalizeItemCyber(i.system?.cyber).scrapcode.state !== "none")
          );
          if (preferred) q("#cyh-item").value = preferred.id;
        }
        recalc();
      };

      const recalc = () => {
        const { methodKey, method, targetActor, targetItem, secKey, xVal, manualWard, extraMod } = resolveSelection();
        q("#cyh-method-desc").textContent = method.desc;
        const isElec = methodKey === "electronic";
        q("#cyh-sec-row").style.display = (isElec || !targetActor) ? "" : "none";
        q("#cyh-x-wrap").style.display = method.variableX ? "" : "none";
        q("#cyh-ward-wrap").style.display = (!targetItem && methodKey !== "repairScrapcode") ? "" : "none";

        // Если выбран предмет с заданной электронной защитой — подставляем её в селект.
        if (isElec && targetItem) {
          const itemSec = normalizeItemCyber(targetItem.system?.cyber).electronicSecurity;
          if (itemSec && itemSec !== "none" && !q("#cyh-sec").dataset.touched) {
            q("#cyh-sec").value = itemSec;
          }
        }

        // Полоса защиты цели
        const defBits = [];
        if (targetActor) {
          const tDef = computeActorCyberDefense(targetActor);
          if (tDef.lexInviolateMod) defBits.push(`🛡 Lex Inviolate ${tDef.lexInviolateMod}`);
          if (tDef.hasScrapcodeFracture) defBits.push("⚡ Излом Скрапкода (иммунитет бионики)");
          if (tDef.techsorcismWardBonus) defBits.push(`✨ Оберег Техзорцизма +${tDef.techsorcismWardBonus}`);
          if (tDef.hasMechanicumImplants || tDef.hasInterfaceConnection) defBits.push(`Tech-Use(I) цели: ${tDef.techUseTotal}`);
        }
        if (targetItem) {
          const ew = computeItemEffectiveWard(targetItem, targetActor, { attackKind: method.attackKind || "nootheurgy" });
          defBits.push(`Инфограждение предмета: ${ew.total}${ew.notes.length ? ` (${ew.notes.join(", ")})` : ""}`);
          const cy = normalizeItemCyber(targetItem.system?.cyber);
          if (cy.scrapcode.state !== "none") defBits.push(`Скрапкод: ${SCRAPCODE_STATES[cy.scrapcode.state]?.label} (Усп. ${cy.scrapcode.dos}, Cor.b ${cy.scrapcode.corBonus})`);
        }
        const strip = q("#cyh-def-strip");
        strip.textContent = defBits.length ? defBits.join(" · ") : "Особых киберзащит на цели не обнаружено.";
        strip.style.display = "";

        // Живой предпросмотр порогов
        const prev = q("#cyh-preview");
        const runBtn = dlg?.element?.querySelector?.("button[data-action='run'], .dialog-button.run");
        if (isElec) {
          if (runBtn) runBtn.disabled = false;
          const itemWard = targetItem ? normalizeItemCyber(targetItem.system?.cyber).infoWard : manualWard;
          const sample = evaluateElectronicHack({ actor, securityKey: q("#cyh-sec").value || secKey, extraMod, rollValue: 50, manualWard: itemWard });
          const limLbl = sample.limitingSkill === "techUse" ? "Tech-Use" : "Security";
          prev.innerHTML = `<span>Комбинированный тест (стр. 25, 61): <b>min(Tech-Use ${sample.thrTech}, Security ${sample.thrSec}) = ${sample.threshold}%</b></span><small>Ограничитель: ${limLbl} · Защита ${sample.securityMod >= 0 ? "+" : ""}${sample.securityMod}${sample.uplinkMod ? ` · Аплинк ${sample.uplinkMod > 0 ? "+" : ""}${sample.uplinkMod}` : ""}${itemWard ? ` · Инфограждение ${itemWard}` : ""}</small>`;
        } else {
          const sample = evaluateOpposedCyberHack({
            attacker: actor, defenderActor: targetActor, targetItem,
            methodKey, xVal, extraMod,
            manualWard: targetItem ? null : manualWard,
            attackerRoll: 50, defenderRoll: 50
          });
          if (runBtn) runBtn.disabled = Boolean(sample.blocked);
          if (sample.blocked) {
            prev.innerHTML = `<span class="is-bad">⛔ ${esc(sample.blockedReason)}</span>`;
          } else {
            const defTxt = methodKey === "repairScrapcode"
              ? "Нужно 4+ Успехов (провал → +1 Усталость)"
              : `Защита: Инф./Зараж. ${sample.defenderAutoDos} Усп.${sample.defenderThreshold ? ` или встречный ≤ ${sample.defenderThreshold}%` : ""}`;
            const costTxt = sample.cogCost > 0 ? ` · Цена <b>${sample.cogCost} ⚙</b>` : "";
            const ironNote = sample.ironWarning ? `<small class="is-warn">⚠ ${esc(sample.ironWarning)}</small>` : "";
            prev.innerHTML = `<span>Порог атакующего: <b>${sample.attackerThreshold}%</b>${costTxt}</span><small>${esc(defTxt)}</small>${ironNote}`;
          }
        }
        dlg?.setPosition?.({ height: "auto" });
      };

      q("#cyh-actor").addEventListener("change", syncItems);
      q("#cyh-sec").addEventListener("change", () => { q("#cyh-sec").dataset.touched = "1"; recalc(); });
      ["#cyh-method", "#cyh-item", "#cyh-x", "#cyh-ward", "#cyh-mod"].forEach(sel => {
        q(sel)?.addEventListener("change", recalc);
        q(sel)?.addEventListener("input", recalc);
      });
      syncItems();
    },
    buttons: {
      ...(isGM ? {
        minigame: {
          icon: '<i class="fa-solid fa-microchip"></i>',
          label: "Мини-игра (ГМ)",
          callback: async (html) => {
            const root = html?.[0] ?? html;
            const q = (s) => root.querySelector(s);
            const methodKey = q("#cyh-method").value;
            const method = HACK_METHODS[methodKey] || HACK_METHODS.electronic;
            const actorUuid = q("#cyh-actor").value;
            const targetActor = targets.find(t => t.uuid === actorUuid)?.actor || null;
            const itemId = q("#cyh-item").value;
            const targetItem = targetActor?.items?.get?.(itemId) || null;
            const secKey = q("#cyh-sec").value || "medium";
            const objName = String(q("#cyh-obj")?.value || "").trim();
            const xVal = Math.max(1, parseInt(q("#cyh-x")?.value, 10) || 1);
            const manualWard = Math.max(0, parseInt(q("#cyh-ward")?.value, 10) || 0);
            const extraMod = parseInt(q("#cyh-mod")?.value, 10) || 0;
            const chosenGame = String(q("#cyh-minigame")?.value || "auto");
            const targetTitle = targetItem
              ? `${targetActor?.name ? `${targetActor.name}: ` : ""}${targetItem.name}`
              : (targetActor?.name || objName || "Электронный узел");

            const itemWard = targetItem
              ? computeItemEffectiveWard(targetItem, targetActor, { attackKind: method.attackKind || "nootheurgy" }).total
              : manualWard;

            if (methodKey !== "electronic") {
              const precheck = evaluateOpposedCyberHack({
                attacker: actor, defenderActor: targetActor, targetItem,
                methodKey, xVal, extraMod,
                manualWard: targetItem ? null : manualWard,
                attackerRoll: 50, defenderRoll: 50
              });
              if (precheck.blocked) return ui.notifications?.warn(precheck.blockedReason);
              const cogCost = method.variableX ? xVal : (method.cogCost || 0);
              if (cogCost > 0) {
                if (!actor.system?.cognition) return ui.notifications?.warn(`У персонажа нет запаса Когниции (нужно ${cogCost} ⚙).`);
                const curCog = Number(actor.system.cognition.value) || 0;
                if (curCog < cogCost) return ui.notifications?.warn(`Недостаточно Когниции: нужно ${cogCost} ⚙, есть ${curCog} ⚙.`);
              }
            }

            const ctx = method.group === "vox" ? "vox"
              : (method.group === "scrapcode" || methodKey === "repairScrapcode") ? "scrapcode"
              : (methodKey === "electronic" ? "cyber_item" : "noosphere");

            const { openHackMinigame } = await import("./hacking/app.mjs");
            const mg = await openHackMinigame({
              actor,
              targetTitle: `${method.short}: ${targetTitle}`,
              security: secKey,
              infoWard: itemWard,
              extraMod,
              gameKey: chosenGame,
              context: ctx,
              postChat: false,
              _authorized: true
            });
            if (!mg || mg.mode === "cancelled") return;

            if (methodKey === "electronic") {
              let patched = false;
              if (mg.ok && targetActor && targetItem) {
                patched = await applyCyberItemPatch(targetActor, targetItem, {
                  "system.cyber.hacked": { active: true, mode: "unlocked", by: actor.name, dos: Math.max(1, mg.dos || 1), roundsLeft: 0 }
                });
              }
              await ChatMessage.create(applyChatMode({
                speaker: ChatMessage.getSpeaker({ actor }),
                content: `<div class="wh-roll-result wh-tech-chat-card">
                  <div class="roll-header">${rollIcon("gear", "#74e8ff")}Электронный взлом (мини-игра): ${esc(targetTitle)}</div>
                  <div class="roll-threshold">Сложность: Ур. ${mg.level}/10${itemWard ? ` · Инфограждение ${itemWard}` : ""} · ${esc(mg.summary)}</div>
                  <div class="roll-outcome">${mg.ok
                    ? `<span class="roll-success">Взлом успешен — ${Math.max(1, mg.dos || 1)} ${_degWord(Math.max(1, mg.dos || 1))}${patched ? " · статус предмета обновлён" : ""}!</span>`
                    : `<span class="roll-failure">Вторжение прервано (ошибок: ${mg.mistakes}).</span>`}</div>
                </div>`
              }, chatMode()));
              return;
            }

            const cogCost = method.variableX ? xVal : (method.cogCost || 0);
            if (cogCost > 0 && actor.isOwner && actor.system?.cognition) {
              const curCog = Number(actor.system.cognition.value) || 0;
              await actor.update({ "system.cognition.value": Math.max(0, curCog - cogCost) });
            }

            const synthRes = evaluateOpposedCyberHack({
              attacker: actor,
              defenderActor: targetActor,
              targetItem,
              methodKey,
              xVal,
              extraMod,
              manualWard: targetItem ? null : manualWard,
              attackerRoll: mg.ok ? 1 : 100,
              defenderRoll: mg.ok ? 100 : 1,
              forcedWin: Boolean(mg.ok),
              forcedDos: Math.max(1, Number(mg.dos) || 1)
            });
            if (!mg.ok && synthRes.fatigueGain > 0 && actor.isOwner) {
              const { addFatigue } = await import("../combat/fatigue.mjs");
              await addFatigue(actor, synthRes.fatigueGain);
            }
            let patched = false;
            if (mg.ok && synthRes.itemPatch && targetActor && targetItem) {
              patched = await applyCyberItemPatch(targetActor, targetItem, synthRes.itemPatch);
            }
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-header">${techIcon("cognition")} ${esc(method.short)} (мини-игра): ${esc(targetTitle)}</div>
                <div class="roll-threshold">Ур. ${mg.level}/10${cogCost ? ` · −${cogCost} ⚙` : ""} · ${esc(mg.summary)}</div>
                <div class="roll-outcome">${mg.ok
                  ? `<span class="roll-success">${esc(synthRes.outcomeSummary)}${patched ? " (предмет обновлён)" : ""}</span>`
                  : `<span class="roll-failure">${esc(synthRes.outcomeSummary)}</span>`}</div>
              </div>`
            }, chatMode()));
          }
        }
      } : {}),
      run: {
        icon: '<i class="fa-solid fa-dice-d20"></i>',
        label: "Бросок 1d100",
        callback: async (html) => {
          const root = html?.[0] ?? html;
          const q = (s) => root.querySelector(s);
          const methodKey = q("#cyh-method").value;
          const actorUuid = q("#cyh-actor").value;
          const targetActor = targets.find(t => t.uuid === actorUuid)?.actor || null;
          const itemId = q("#cyh-item").value;
          const targetItem = targetActor?.items?.get?.(itemId) || null;
          const secKey = q("#cyh-sec").value || "medium";
          const objName = String(q("#cyh-obj")?.value || "").trim();
          const xVal = Math.max(1, parseInt(q("#cyh-x")?.value, 10) || 1);
          const manualWard = Math.max(0, parseInt(q("#cyh-ward")?.value, 10) || 0);
          const extraMod = parseInt(q("#cyh-mod")?.value, 10) || 0;
          const targetTitle = targetItem
            ? `${targetActor?.name ? `${targetActor.name}: ` : ""}${targetItem.name}`
            : (targetActor?.name || objName || "Электронный узел");

          // Ветка A: Комбинированный электронный взлом (Tech-Use + Security → min, стр. 25, 61)
          if (methodKey === "electronic") {
            const roll = await new Roll("1d100").evaluate();
            const itemWard = targetItem ? normalizeItemCyber(targetItem.system?.cyber).infoWard : manualWard;
            const res = evaluateElectronicHack({ actor, securityKey: secKey, extraMod, rollValue: roll.total, manualWard: itemWard });
            let patched = false;
            if (res.success && targetActor && targetItem) {
              patched = await applyCyberItemPatch(targetActor, targetItem, {
                "system.cyber.hacked": { active: true, mode: "unlocked", by: actor.name, dos: res.dos, roundsLeft: 0 }
              });
            }
            const dice = await roll.render();
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              rolls: [roll],
              sound: CONFIG.sounds.dice,
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-header">${rollIcon("gear", "#74e8ff")}Электронный взлом: ${esc(targetTitle)}</div>
                <div class="roll-threshold">Комбинированный тест (стр. 25, 61): Tech-Use(I) ${res.thrTech} / Security(I) ${res.thrSec} → Порог <b>${res.threshold}%</b> · «${esc(res.securityLabel)}»${res.ward ? ` · Инфограждение ${res.ward}` : ""}</div>
                <div class="roll-dice">Бросок: <b>${res.rollValue}</b></div>
                <div class="roll-outcome">${res.success
                  ? `<span class="roll-success">Взлом успешен — ${res.dos} ${_degWord(res.dos)}${patched ? " · статус предмета обновлён" : ""}!</span>`
                  : (res.res.success && res.ward > 0
                    ? `<span class="roll-failure">Инфограждение устояло (${res.dos} Усп. ≤ ${res.ward} Усп. защиты).</span>`
                    : `<span class="roll-failure">Провал (${res.dof} ${_degWord(res.dof)})${res.alarmTriggered ? " — ⚠ СРАБОТАЛА ТРЕВОГА / БЛОКИРОВКА!" : ""}</span>`)}</div>
                <details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${dice}</details>
              </div>`
            }, chatMode()));
            return;
          }

          // Ветка B: Встречный Ноосферный взлом / Вокс / Скрапкод / Техзорцизм / Ремонт Скрапкода
          const method = HACK_METHODS[methodKey];
          const precheck = evaluateOpposedCyberHack({
            attacker: actor, defenderActor: targetActor, targetItem,
            methodKey, xVal, extraMod,
            manualWard: targetItem ? null : manualWard,
            attackerRoll: 50, defenderRoll: 50
          });
          if (precheck.blocked) return ui.notifications?.warn(precheck.blockedReason);
          const cogCost = method.variableX ? xVal : (method.cogCost || 0);
          if (cogCost > 0) {
            if (!actor.system?.cognition) {
              return ui.notifications?.warn(`У персонажа нет запаса Когниции (нужно ${cogCost} ⚙).`);
            }
            const curCog = Number(actor.system.cognition.value) || 0;
            if (curCog < cogCost) {
              return ui.notifications?.warn(`Недостаточно Когниции: нужно ${cogCost} ⚙, есть ${curCog} ⚙.`);
            }
          }

          const aRoll = await new Roll("1d100").evaluate();
          const allRolls = [aRoll];
          const tDef = targetActor ? computeActorCyberDefense(targetActor) : null;
          const needDefRoll = methodKey !== "repairScrapcode" && methodKey !== "techsorcismPurge" && Boolean(
            methodKey === "techsorcismRebellion"
            || methodKey === "numericaDominion"
            || methodKey === "numericaSubjugation"
            || methodKey === "infoParry"
            || (tDef && (tDef.hasMechanicumImplants || tDef.hasInterfaceConnection))
          );
          let dRoll = null;
          if (needDefRoll) {
            dRoll = await new Roll("1d100").evaluate();
            allRolls.push(dRoll);
          }

          const res = evaluateOpposedCyberHack({
            attacker: actor,
            defenderActor: targetActor,
            targetItem,
            methodKey,
            xVal,
            extraMod,
            manualWard: targetItem ? null : manualWard,
            attackerRoll: aRoll.total,
            defenderRoll: dRoll?.total ?? null
          });
          if (res.blocked) return ui.notifications?.warn(res.blockedReason);

          if (res.cogCost > 0 && actor.isOwner && actor.system?.cognition) {
            const curCog = Number(actor.system.cognition.value) || 0;
            await actor.update({ "system.cognition.value": Math.max(0, curCog - res.cogCost) });
          }
          if (res.fatigueGain > 0 && actor.isOwner) {
            const { addFatigue } = await import("../combat/fatigue.mjs");
            await addFatigue(actor, res.fatigueGain);
          }

          let patched = false;
          if (res.itemPatch && targetActor && targetItem) {
            patched = await applyCyberItemPatch(targetActor, targetItem, res.itemPatch);
          }

          const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");
          const defLine = methodKey === "repairScrapcode"
            ? ""
            : `<div class="roll-threshold">Защита: ${res.defenderAutoDos > 0 ? `Инфограждение/Зараж. <b>${res.defenderAutoDos} Усп.</b>` : "Инфограждение 0"}${dRoll ? ` · встречный ≤ <b>${res.defenderThreshold}</b>, бросок <b>${dRoll.total}</b> (${res.defenderRollDos} Усп.)` : ""} → Итог защиты: <b>${res.defenderFinalDos} Усп.</b></div>`;

          await ChatMessage.create(applyChatMode({
            speaker: ChatMessage.getSpeaker({ actor }),
            rolls: allRolls,
            sound: CONFIG.sounds.dice,
            content: `<div class="wh-roll-result wh-tech-chat-card">
              <div class="roll-header">${techIcon("cognition")} ${esc(method.short)}: ${esc(targetTitle)}</div>
              <div class="roll-threshold">Атакующий ≤ <b>${res.attackerThreshold}</b>${res.cogCost ? ` · −${res.cogCost} ⚙` : ""}${res.ironMod ? ` · Железо ${res.ironMod > 0 ? "+" : ""}${res.ironMod}` : ""}${res.lexPen ? ` · Lex Inviolate ${res.lexPen}` : ""} → бросок <b>${res.attackerRoll}</b> (${res.attackerSuccess ? `${res.attackerDos} Усп.` : `провал ${res.attackerDof}`})</div>
              ${defLine}
              <div class="roll-outcome">${res.attackerWin
                ? `<span class="roll-success">${esc(res.outcomeSummary)}${patched ? " (предмет обновлён)" : ""}</span>`
                : `<span class="roll-failure">${esc(res.outcomeSummary)}</span>`}</div>
              <details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${dice}</details>
            </div>`
          }, chatMode()));
        }
      },
      cancel: { label: "Закрыть" }
    },
    default: "run"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 520 });

  dlg.render(true);
  return dlg;
}
