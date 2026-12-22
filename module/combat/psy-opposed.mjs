// module/combat/psy-opposed.mjs
// Встречный тест цели против психосилы (стр. 25): кнопка в карточке манифестации.
// Побеждает тот, у кого больше Успехов (Провалы — со знаком минус); при равенстве —
// у кого выше Предел, с 1 Успехом. «vss» (безопасный): Провалы проигравшего не
// прибавляются к Успехам победителя. Психотест псайкера уже успешен (иначе кнопки нет).
import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../constants/skills.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { testOpts, rollTest } from "../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode, formatSigned } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { buildEnhancedPsyOpposedData } from "../automation/combat/chat-actions.mjs";
import { ignoresTelepathy } from "../elite/xenos-passives.mjs";
import { beastMindControl } from "../elite/beast-context.mjs";

function _resolveDefenderSkillBase(actor, skillKey) {
  const singleDef = SKILLS_DEF[skillKey];
  const groupDef = GROUP_SKILLS_DEF[skillKey];
  const def = singleDef || groupDef;
  if (!def) return null;
  const sys = actor?.system || {};
  const charKey = def.char || "int";
  const charTot = Number(sys.characteristics?.[charKey]?.total) || 0;
  if (singleDef) {
    const sk = sys.skills?.[skillKey];
    if (sk && sk.total != null && Number.isFinite(Number(sk.total))) {
      return { base: Number(sk.total), charKey, label: def.label || skillKey };
    }
    const rankBon = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
    return { base: charTot + rankBon + (Number(sk?.miscBonus ?? sk?.misc) || 0), charKey, label: def.label || skillKey };
  }
  const arr = sys.groupSkills?.[skillKey];
  if (Array.isArray(arr) && arr.length) {
    let best = -999;
    for (const entry of arr) {
      if (entry?.total != null && Number.isFinite(Number(entry.total))) {
        best = Math.max(best, Number(entry.total));
      } else {
        const rankBon = SKILL_RANKS[entry?.rank ?? "untrained"]?.bonus ?? -20;
        best = Math.max(best, charTot + rankBon + (Number(entry?.miscBonus ?? entry?.misc) || 0));
      }
    }
    if (best > -999) return { base: best, charKey, label: def.label || skillKey };
  }
  return { base: charTot - 20, charKey, label: def.label || skillKey };
}

export async function rollPsyOpposed(ds, { isPsyPower = undefined, message } = {}) {
  const targets = [...(game.user.targets ?? [])];
  const tokens = targets.length ? targets : (canvas.tokens?.controlled ?? []);
  if (!tokens.length) return ui.notifications.warn("⚠️ Отметьте цель или выделите её токен.");
  const casterDeg = Number(ds.deg) || 0, casterThr = Number(ds.threshold) || 0;
  const skillKey = String(ds.skill || "").trim();
  const key = ds.char || "wp", mod = Number(ds.mod) || 0, safe = ds.safe === "1";
  const isInterrogate = ds.interrogate === "1";
  const isHated = ds.hated === "1";
  const effectiveIsPsy = isPsyPower !== undefined
    ? Boolean(isPsyPower)
    : (ds?.isPsy !== "0" && ds?.isPsyPower !== "0" && ds?.isPsyPower !== false);
  let caster = null;
  if (ds.caster && typeof globalThis.fromUuid === "function") {
    try {
      const doc = await fromUuid(ds.caster);
      caster = doc?.actor ?? doc ?? null;
    } catch {
      caster = null;
    }
  }

  const cast = message?.flags?.["warhammer-dbc"]?.psyCast;
  const power = caster?.items?.get?.(cast?.itemId);
  const isMindControl = ds.mindControl === "1" || !!power?.system?.effects?.specialTags?.includes?.("mindControl");
  for (const tok of tokens) {
    const actor = tok.actor ?? tok.document?.actor;
    if (!actor) continue;
    if (effectiveIsPsy && ignoresTelepathy(actor, message)) {
      ui.notifications.info(actor.name + " · иммунитет к Телепатии.");
      continue;
    }
    if (!actor.isOwner && !game.user.isGM) { ui.notifications.warn(`Нет прав бросать за «${actor.name}».`); continue; }

    const skillInfo = skillKey ? _resolveDefenderSkillBase(actor, skillKey) : null;
    const effCharKey = skillInfo ? skillInfo.charKey : key;
    const abbr = skillInfo ? skillInfo.label : (CHARACTERISTICS[key]?.abbr ?? key.toUpperCase());

    const data = buildEnhancedPsyOpposedData(actor, {
      charKey: effCharKey,
      baseMod: mod,
      isPsyPower: effectiveIsPsy,
      isMindControl,
      isInterrogate,
      isHated
    });

    if (data.autoNullify) {
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `
          <div class="wh-roll-result">
            <div class="roll-header">${rollIcon("shield", "#8fd0ff")}Нуль-поле — ${esc(ds.power)}</div>
            <div class="roll-threshold">Защитник: <b>${esc(actor.name)}</b></div>
            <div class="roll-outcome"><span class="roll-success">Нуль-поле автоматически аннулирует психосилу «${esc(ds.power)}»!</span></div>
          </div>`
      }, chatMode()));
      continue;
    }

    const effBase = skillInfo ? skillInfo.base : data.base;
    const effThreshold = skillInfo ? (skillInfo.base + data.totalMod) : data.threshold;

    const t = await rollTest(effThreshold, {
      ...testOpts(actor, effCharKey),
      mode: data.advantage ? "adv" : "normal"
    });
    const defSigned = t.success ? t.deg : -t.deg;
    // Безопасный встречный: Провалы проигравшего не добавляются победителю.
    const defForDiff = (safe && !t.success) ? 0 : defSigned;
    let casterWins, margin;
    if (casterDeg !== defSigned) {
      casterWins = casterDeg > defSigned;
      margin = casterWins ? casterDeg - defForDiff : defSigned - casterDeg;
    } else {
      casterWins = casterThr >= effThreshold;
      margin = 1;
    }

    if (casterWins && effectiveIsPsy && isMindControl && await beastMindControl(actor)) {
      data.notes.push("Мастер Зверей · зверь бездействует до окончания контроля разума.");
    }
    const modDesc = data.mods.map(m => `${esc(m.label)} ${esc(formatSigned(m.value))}`).join(", ");
    const casterFallback = effectiveIsPsy ? "Псайкер" : "Техножрец";
    const verdict = casterWins
      ? `<span class="roll-failure">${esc(caster?.name ?? casterFallback)} побеждает — ${margin} ${_degWord(margin)} на встречном</span>`
      : `<span class="roll-success">${esc(actor.name)} сопротивляется — ${margin} ${_degWord(margin)}</span>`;
    const notesHtml = data.notes.map(n => `<div class="roll-threshold" style="font-size:0.82em;opacity:0.9;">${esc(n)}</div>`).join("");

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("spark", effectiveIsPsy ? "#c98bff" : "#68c8d8")}Сопротивление: ${esc(ds.power)}</div>
          <div class="roll-threshold">${esc(abbr)}: <b>${effBase}</b>${modDesc ? ` (${modDesc})` : ""} → Порог: <b>${effThreshold}</b>${safe ? " · безопасный (vss)" : ""}</div>
          <div class="roll-dice">Бросок: <b>${t.roll.total}</b></div>
          <div class="roll-threshold" style="font-size:0.85em;">${t.other != null ? `Преимущество (второй: ${t.other}) · ` : ""}Тест цели: ${t.success ? `успех, ${t.deg} ${_degWord(t.deg)}` : `провал, ${t.deg} ${_degWord(t.deg)}`} · ${effectiveIsPsy ? "Псайкер" : "Активация"}: ${casterDeg} ${_degWord(casterDeg)} (Порог ${casterThr})</div>
          <div class="roll-outcome">${verdict}</div>
          ${notesHtml}
        </div>`,
      rolls: t.rolls,
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }
}
