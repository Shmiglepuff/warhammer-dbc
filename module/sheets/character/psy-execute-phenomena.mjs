import { modifier as aet } from "../../constants/necrons/runtime.mjs";
// module/sheets/character/psy-execute-phenomena.mjs
// Лоялистские/астральные побочные эффекты, Феномены Варпа, Прорывы Варпа и Варп-Шок.

import { navigatorPhenomenaImmune } from "../../helpers/navigator.mjs";
import { readVeil, writeVeil } from "../../helpers/veil-state.mjs";
import { getPeril, getPhenomenon } from "../../constants/psyker-tables.mjs";
import { isImperialLoyalist } from "../../constants/races.mjs";
import { isAeldariBranch } from "../../constants/aeldari-branches.mjs";
import { toadFailK, toadPhenOn } from "../../helpers/toad-rules.mjs";
import { esc } from "../../helpers/html.mjs";
import { eldarNormalPhenomena, psyActorItems } from "./psy-rules.mjs";

/**
 * Применяет побочные эффекты Книги Трона (запретные дисциплины) и Астропатии
 * (Усталость, искажение послания). Возвращает дополнительные броски.
 */
export async function resolveLoyalAndAstralEffects({
  actor, item, sys, isLoyal, curCorVal, success, deg,
  astroDistObj, astroIntObj, astroDistMod, actorUpdates, corAcc = null, loyalNotes
}) {
  const extraRolls = [];
  const addFailureCor = (amt) => {
    if (!amt) return;
    if (corAcc) corAcc.failure = (Number(corAcc.failure) || 0) + amt;
    else actorUpdates["system.corruption.value"] = (actorUpdates["system.corruption.value"] ?? curCorVal) + amt;
  };

  if (isLoyal) {
    const disc = sys.discipline || "";
    const sub = sys.subtype || "";
    const isDivine = ["slaanesh", "nurgle", "tzeentch", "toadSlaanesh", "toadNurgle", "toadTzeentch"].includes(disc);
    if (isDivine) {
      const cr = await new Roll("1d5").evaluate();
      extraRolls.push(cr);
      addFailureCor(cr.total);
      loyalNotes.push(`<b>Запретная Божественная дисциплина:</b> тяжкое Прегрешение и <b>+${cr.total} Порчи от Провала</b> (1d5).`);
    } else if (disc === "sorcery" || disc === "toadSorcery") {
      if (success) {
        addFailureCor(1);
        loyalNotes.push("<b>Колдовство (только Радикалы):</b> +1 Порча от Провала за успешную манифестацию (пуритане карают как ересь).");
      } else {
        loyalNotes.push("<b>Колдовство:</b> доступно только Радикалам (пуритане карают как ересь).");
      }
    } else if (disc === "daemonology") {
      if (/Пагубн|Malefic/i.test(sub)) {
        let addC = 0;
        if (curCorVal <= 29) {
          const cr = await new Roll("1d5").evaluate();
          extraRolls.push(cr);
          addC = cr.total;
        } else if (curCorVal <= 59) {
          addC = 1;
        }
        if (addC) addFailureCor(addC);
        loyalNotes.push(`<b>Пагубная Демонология (только Радикалы):</b>${addC ? ` <b>+${addC} Порчи от Провала</b>` : ""} (+1 за час поддержания).`);
      } else if (curCorVal >= 30) {
        loyalNotes.push(`<b>Чистая Демонология (Cor ${curCorVal} ≥ 30):</b> обжигает псайкера по правилам корбука (стр. 309).`);
      }
    } else if (disc === "bloodMagic") {
      const gs = actor.system.geneSeed || {};
      const isIX = /Кровав[а-яё]*\s+Ангел|Blood\s+Angel|Сангвин|\bIX\b/i.test(
        `${gs.chapter || ""} ${gs.legion || ""} ${gs.cultureChapter || ""} ${gs.cultureLegion || ""} ${actor.system.chapter || ""} ${actor.system.legion || ""} ${actor.system.archetype || ""}`
      );
      if (isIX) {
        loyalNotes.push("Сангвинария (IX Легион): без Порчи при использовании крови врагов в бою (−10 соц. тесты с пуританами при раскрытии).");
      } else if (success) {
        addFailureCor(1);
        loyalNotes.push("<b>Магия Крови (приравнена к Колдовству):</b> только Радикалам; <b>+1 Порча от Провала</b>.");
      }
    }
  }

  const astralFatigue = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)/i.test(item.name);
  const astralDistort = /Астральн(ая Телепатия|ый Слушатель)|Astral (Telepathy|Listener)|Толкование Снов|Dream Deciphering/i.test(item.name);

  if (astralFatigue) {
    const { addFatigue } = await import("../../combat/fatigue.mjs");
    await addFatigue(actor, 1);
    loyalNotes.push("Астропатия: <b>+1 Усталость</b>; важное послание (решает ГМ) — тест T+0, провал → <b>1d5 временного урона к W</b> (1/сутки покоя; при 96–00 или 5+ Провалах −1 W навсегда).");
  }
  if (astralDistort) {
    if (astroDistObj) loyalNotes.push(`Дальность: ${esc(astroDistObj.label)} (доставка: ${esc(astroDistObj.time)}).`);
    if (success && deg >= 3) {
      loyalNotes.push("Искажение послания: <b>3+ Успеха — послание доходит чисто!</b>");
    } else if (!success && deg >= 3) {
      const { ASTRO_DISTORTION } = await import("../../constants/psyker.mjs");
      const d = ASTRO_DISTORTION.at(-1);
      loyalNotes.push(`Искажение послания (<b>3+ Провала — авто-Крик 10+</b>): <b>${esc(d.name)}.</b> ${d.text}`);
    } else {
      const { ASTRO_DISTORTION } = await import("../../constants/psyker.mjs");
      let formula;
      if (!success) {
        const extra = Math.max(0, deg - 1) + astroDistMod;
        formula = extra > 0 ? `1d10 + ${extra}` : (extra < 0 ? `1d10 - ${Math.abs(extra)}` : "1d10");
      } else {
        formula = astroDistMod > 0 ? `1d8 + ${astroDistMod}` : (astroDistMod < 0 ? `1d8 - ${Math.abs(astroDistMod)}` : "1d8");
      }
      const dr = await new Roll(formula).evaluate();
      extraRolls.push(dr);
      let resVal = Math.max(1, dr.total);
      if (success && !astroIntObj?.breaksCap) resVal = Math.min(8, resVal);
      const d = ASTRO_DISTORTION.find(x => resVal >= x.min && resVal <= x.max) || ASTRO_DISTORTION.at(-1);
      loyalNotes.push(`Искажение послания (${formula} = ${resVal}): <b>${esc(d.name)}.</b> ${d.text}`);
    }
  }

  return extraRolls;
}

/**
 * Определяет срабатывание Психического Феномена, Варп-Прорыва и Варп-Шока,
 * записывает аномалии Завесы и обновляет actorUpdates.
 */
export async function resolvePsyPhenomenaAndWarpShock({
  actor, opts, NAT, PATH, MODE, tpfx, effMode, rv, success,
  fullEPR, phenMod, curCorVal, drukhariPain, actorUpdates, loyalNotes, toadNotes,
  takenLoyalCharge = null, eldarOverload = null
}) {
  const extraRolls = [];
  let phenomena = false;
  const isDouble = (rv % 11 === 0) || rv === 100;

  if (opts.eldar && eldarOverload?.active) {
    phenomena = true;
    loyalNotes.push(eldarOverload.note);
  } else if (PATH.phenOnly66) {
    phenomena = (effMode === "normal") && success && rv === 66;
  } else if (PATH.phenOnly66_99) {
    phenomena = (effMode === "normal") && (rv === 66 || rv === 99);
  } else if (PATH.phenOnly88_99) {
    phenomena = (effMode === "normal") && (rv === 88 || rv === 99);
  } else if (PATH.phenOnly99) {
    phenomena = (effMode === "normal") && rv === 99;
  } else if (opts.eldar) {
    if (effMode === "safe") {
      phenomena = false;
    } else if (effMode === "normal") {
      phenomena = eldarNormalPhenomena(rv, success);
    } else {
      phenomena = true;
      loyalNotes.push(`Усиленное Древнее Мастерство: гарантированный Феномен; сила получает <b>Цикл (${actor.system.psyker?.rating || 1})</b>`);
    }
  } else if (MODE.phenomena === "always") {
    phenomena = true;
  } else if (MODE.phenomena === "double") {
    phenomena = (success && isDouble) || rv === 99;
  }

  // Жабья Книга: Феномен при провале не срабатывает на всех 4 путях с ограниченными числами Феноменов.
  const failK = toadFailK();
  if (tpfx?.loyalForcePhen) phenomena = true;
  const restrictedPathPhen = Boolean(PATH.phenOnly66 || PATH.phenOnly66_99 || PATH.phenOnly88_99 || PATH.phenOnly99);
  if (!phenomena && failK && !success && effMode !== "safe" && !opts.eldar && !restrictedPathPhen) {
    const fr = await new Roll("1d100").evaluate();
    extraRolls.push(fr);
    const need = Math.max(1, 100 - failK * fullEPR);
    phenomena = fr.total >= need;
    toadNotes.push(`Феномен при провале (k=${failK}): 1d100 = ${fr.total}, нужно ${need}+ → ${phenomena ? "<b>Феномен</b>" : "нет"}`);
  }

  if(aet(actor,"phenomena")){phenomena=true;phenMod+=35;}
  let phenSection;
  let perilTriggered = false;
  let lastPhenVal = 0;
  if (phenomena) {
    let phenRoll = await new Roll(`1d100 + ${phenMod}`).evaluate();
    extraRolls.push(phenRoll);
    let favNote = "";
    if (tpfx.twoPhen) {
      const alt = await new Roll(`1d100 + ${phenMod}`).evaluate();
      extraRolls.push(alt);
      favNote = `Favoured by the Warp: броски ${phenRoll.total} и ${alt.total} — выбран меньший.`;
      if (alt.total < phenRoll.total) phenRoll = alt;
    }
    const phenVal = phenRoll.total;
    lastPhenVal = phenVal;
    const phen = getPhenomenon(phenVal, fullEPR);
    const TIER = ["", "эPR 1–7", "эPR 8–14", "эPR 15+"];
    const prevLine = (e) => (e.toad && e.prev?.length)
      ? `<div class="psy-phen-text" style="font-size:.85em;opacity:.8">Нижние ступени: ${e.prev.map((t, i) => `<b>${TIER[i + 1]}:</b> ${t}`).join(" ")}</div>` : "";
    const anomalyLine = (e) => (e.toad && e.anomaly)
      ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">Аномалия${e.anomalyForced ? " (эPR 15+ — остаётся всегда)" : " (если Феномен повторится на том же месте)"}: ${e.anomaly}</div>` : "";

    if (phen.toad && phen.anomaly && game.scenes?.current && game.user?.isGM) {
      try {
        const sc = game.scenes.current;
        const v = readVeil(sc);
        const list = Array.isArray(v.anomalies) ? v.anomalies : [];
        const hit = list.find(a => a.label === phen.label);
        if (hit) hit.count = (hit.count || 1) + 1;
        else list.unshift({ label: phen.label, text: phen.anomaly, forced: !!phen.anomalyForced, count: 1, time: Date.now() });
        v.anomalies = list.slice(0, 25);
        writeVeil(sc, v).catch(err => console.warn("warhammer-dbc | psy veil anomaly write:", err));
      } catch (err) {
        console.warn("warhammer-dbc | psy veil anomaly:", err);
      }
    }

    phenSection = `
      <div class="psy-phenomenon">
        <div class="psy-phen-header">⚠️ Психический Феномен (бросок ${phenVal}${phenMod !== 0 ? `, мод ${phenMod >= 0 ? "+" : ""}${phenMod}` : ""})</div>
        <div class="psy-phen-name">${phen.label}${phen.toad ? ` <span style="font-size:.8em;opacity:.75">· ${TIER[phen.tier]}</span>` : ""}</div>
        <div class="psy-phen-text">${phen.text}</div>
        ${prevLine(phen)}
        ${anomalyLine(phen)}
        ${favNote ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">${favNote}</div>` : ""}
        ${(opts.path === "unholy" || PATH.unholyPhenReroll) ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">Нечестивые Символы: можно перебросить Феномен (оставив второй результат).</div>` : ""}
        ${(NAT.ignoresOwnPhenomena && !phen.peril) ? `<div class="psy-phen-text" style="font-style:italic;opacity:.85">Демонический дар: негативные эффекты собственного Феномена на псайкера не действуют (стр. 289).</div>` : ""}
      </div>`;

    if (phen.peril) {
      perilTriggered = true;
      const pathPerils = PATH.perilsMod || 0;
      let combinedReduce = (tpfx.perilsMod || 0) + pathPerils;
      if (PATH.perilsCap && combinedReduce < PATH.perilsCap) combinedReduce = PATH.perilsCap;
      const perilMod = (toadPhenOn() ? phenMod : 0) + combinedReduce;
      const perilMax = eldarOverload?.active ? (Number(eldarOverload.perilMax) || 60) : 0;
      let perilRoll = await new Roll(perilMod ? `1d100 + ${perilMod}` : "1d100").evaluate();
      extraRolls.push(perilRoll);
      if (perilMax > 0) {
        let rerolls = 0;
        while (perilRoll.total > perilMax && rerolls < 25) {
          rerolls++;
          perilRoll = await new Roll(perilMod ? `1d100 + ${perilMod}` : "1d100").evaluate();
          extraRolls.push(perilRoll);
        }
        if (perilRoll.total > perilMax) perilRoll = { total: perilMax };
      }
      const peril = getPeril(perilRoll.total, fullEPR);
      phenSection += `
        <div class="psy-peril">
          <div class="psy-peril-header">💀 ВАРП-ПРОРЫВ! (бросок ${perilRoll.total}${perilMod ? `, мод ${perilMod >= 0 ? "+" : ""}${perilMod}` : ""})</div>
          <div class="psy-peril-name">${peril.label}${peril.toad ? ` <span style="font-size:.8em;opacity:.75">· ${TIER[peril.tier]}</span>` : ""}</div>
          <div class="psy-peril-text">${peril.text}</div>
          ${prevLine(peril)}
          ${isImperialLoyalist(actor) ? `<div class="psy-peril-text" style="opacity:.8"><i>Книга Трона:</i> надзиратель в поле зрения может Реакцией атаковать псайкера как Беспомощную цель.</div>` : ""}
        </div>`;
    }
  } else if (effMode === "safe") {
    phenSection = `<div class="roll-threshold" style="font-size:0.85em;">Безопасный режим — Феномены не вызываются.</div>`;
  } else {
    phenSection = `<div class="roll-threshold" style="font-size:0.85em;color:var(--cog-phos, #6ee7b7);">Феномен не вызван.</div>`;
  }

  // Варп-Шок / Псайкер-Друкхари / Воля Цегораха (взаимоисключающие ветви — без двойного штрафа Друкхари!).
  const isChaosCaster = NAT.isChaos || (!isAeldariBranch(actor.system.race) && actor.system.alignment === "heretic");
  const isHarlequinCorImmune = actor.system.race === "harlequin"
    || psyActorItems(actor).some(i => i?.type === "trait" && /Will of Cegorach|Воля Цегораха/i.test(String(i.name || "")));
  let warpShockSection = "";
  if (phenomena && takenLoyalCharge?.noWarpShockBelow75 && !perilTriggered && lastPhenVal < 75) {
    warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Полый Сосуд Астрономикона: бросок Феноменов (${lastPhenVal}) ниже 75 — без Варп-Шока.</div>`;
  } else if (phenomena && navigatorPhenomenaImmune(actor,perilTriggered)) {
    warpShockSection = '<div class="roll-threshold">Ген Навигатора защищает от Порчи за Феномен.</div>';
  } else if (phenomena && isHarlequinCorImmune) {
    warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Воля Цегораха (Арлекин): иммунитет к Порче от Варп-Шока (Cor остаётся 0).</div>`;
  } else if (phenomena && actor.system.race === "drukhari") {
    const painCost = perilTriggered ? drukhariPain.perilPainCost : drukhariPain.phenPainCost;
    warpShockSection = `<div class="psy-warpshock">💜 Псайкер-Друкхари (${perilTriggered ? "Варп-Прорыв" : "Феномен"}): потратьте <b>${painCost} Очк. Боли</b> или получите <b>+${painCost} Порчи</b> (Ответвления #71).</div>`;
    if (NAT.isChaos) {
      warpShockSection += `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Демонический дар игнорирует негативные эффекты собственных Феноменов (но не Прорывов).</div>`;
    }
  } else if (phenomena && !isChaosCaster) {
    let corrAmt = 1;
    if (perilTriggered) {
      const corrRoll = await new Roll("1d5").evaluate();
      extraRolls.push(corrRoll);
      corrAmt = corrRoll.total;
    }
    const curCorr = actorUpdates["system.corruption.value"] ?? (actor.system.corruption?.value || 0);
    actorUpdates["system.corruption.value"] = curCorr + corrAmt;
    warpShockSection = `<div class="psy-warpshock">🌀 Варп-Шок: <b>+${corrAmt} Порчи</b>${perilTriggered ? " (1d5 — за Прорыв)" : ""}. Не-Хаоситы в радиусе PR×5 м от Прорыва: тест W+0 или +1 Порчи.</div>`;
  } else if (phenomena && NAT.isChaos) {
    warpShockSection = `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Демонический дар игнорирует негативные эффекты собственных Феноменов (но не Прорывов).</div>`;
  }

  return { phenomena, perilTriggered, phenSection, warpShockSection, extraRolls };
}
