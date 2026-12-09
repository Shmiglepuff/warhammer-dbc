// module/sheets/demon-prince/ascension.mjs
// Манифестация, расчёт Завесы и Возвышение / откат Возвышения Демон-Принца.

import { DP_NATURE_TRAITS, DP_MIGHT, dpManifest } from "../../constants/demon-prince.mjs";
import { veilTotal } from "../../constants/veil.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { DP_CHAR_LABELS } from "./gifts.mjs";

// Эффективное Истончение Завесы на текущей сцене + Якори в Реальности Принца.
export function dpVeilSteps(actor) {
  let t = 0;
  try {
    const scene = canvas?.scene ?? game.scenes?.current ?? null;
    if (scene) t = veilTotal(scene.getFlag("warhammer-dbc", "veil"));
  } catch (_e) { /* сцена не готова */ }
  const anchors = (actor.system.dp?.gifts || []).filter(g => g.key === "realityAnchor").length;
  return t + anchors;
}

export async function rollDemonPrinceManifestation(sheet) {
  const actor = sheet.actor;
  const s = actor.system;
  const formKey = s.form || "trueForm";
  const wb = s.characteristics?.wp?.bonus ?? 0;
  const infb = s.characteristics?.inf?.bonus ?? 0;
  const thin = dpVeilSteps(actor);
  const man = dpManifest(formKey, wb, infb, thin);
  if (!man) {
    return sheet._dpCard(`🩸 Вселение в живого — ${esc(actor.name)}`, [
      "Хост (живое тело) удерживается долговременно, пока W Принца ≥ W хоста.",
      "Если W хоста выше — выброс через 1d10 + 2×W.b − Inf.b Раундов (затем Incorporeal 10−W.b минут)."
    ]);
  }
  const roll = await new Roll(man.formula).evaluate();
  const total = Math.max(man.min, roll.total + man.addend);
  const rollMode = chatMode();
  const thinLine = thin > 0
    ? `Истончение Завесы/Якоря: <b>+${thin}</b> → длительность на ${thin} ступ. дольше (${esc(man.unit)}).`
    : (thin < 0 ? `<span class="bad">Уплотнённая Завеса (${thin}):</span> тесты Нестабильности при любом действии; удержаться труднее.`
                : "Базовая плотность Завесы.");
  const g = sheet._god;
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-dp-card" style="--gc:${g.color};--gc2:${g.gc2};">
        <div class="wh-dp-card-h"><span class="wh-dp-card-sigil" style="-webkit-mask:url('${g.sigil}') center/contain no-repeat;mask:url('${g.sigil}') center/contain no-repeat"></span>🌀 Проявление — ${esc(actor.name)}</div>
        <div class="wh-dp-card-r">${esc(man.formula)} + (2×${wb} − ${infb}) = <b>${total}</b> ${esc(man.unit)} (мин. ${man.min}).</div>
        <div class="wh-dp-card-r">${thinLine}</div>
        <div class="wh-dp-card-r" style="font-size:0.85em;opacity:0.85;">${esc(man.note)}</div>
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, rollMode));
}

export async function performDemonPrinceAscension(sheet) {
  const actor = sheet.actor;
  if (actor.system.dp?.ascended)
    return ui.notifications.warn("Возвышение уже проведено. Сначала откатите его.");

  const opts = Object.entries(DP_CHAR_LABELS)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
    .join("");
  const ally = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Возвышение — союзная Характеристика" },
    classes: ["warhammer-dbc", "wh-holo"],
    rejectClose: false,
    content: `<p>Демоническая Мощь: +10 к <b>S</b> и <b>T</b>, +20 Ран и <b>+10 к союзной Характеристике</b> (по Стереотипу).</p>
              <label>Союзная Характеристика: <select name="ally">${opts}</select></label>`,
    ok: { label: "Возвыситься", callback: (_ev, btn) => btn.form.elements.ally.value }
  }).catch(() => null);
  if (!ally) return;

  const flag = { "warhammer-dbc": { dpAscension: true } };
  const mightBonuses = [{ stat: "s", value: DP_MIGHT.s }, { stat: "t", value: DP_MIGHT.t }];
  if (ally !== "s" && ally !== "t") mightBonuses.push({ stat: ally, value: DP_MIGHT.ally });
  else {
    const existingStat = mightBonuses.find(b => b.stat === ally);
    if (existingStat) existingStat.value += DP_MIGHT.ally;
  }

  const items = [{
    name: "Демоническая Мощь (Возвышение)", type: "trait", img: "icons/svg/aura.svg",
    flags: flag,
    system: {
      description: "",
      benefit: `+10 к S и T, +20 Ран и +10 к союзной Характеристике (${DP_CHAR_LABELS[ally]}). Оружие Принца наносит +1 кубик урона (Могущество Принца).`,
      source: "Возвышение", hasRating: false, rating: 0, hasRating2: false, rating2: 0,
      effects: {
        charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: mightBonuses,
        armourAll: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0
      }
    }
  }];
  for (const t of DP_NATURE_TRAITS) {
    items.push({
      name: t.name, type: "trait", img: "icons/svg/aura.svg", flags: flag,
      system: {
        description: "", benefit: t.benefit, source: "Возвышение",
        hasRating: t.rating != null, rating: t.rating ?? 0, hasRating2: false, rating2: 0,
        effects: {
          charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
          armourAll: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0, ...(t.effects || {})
        }
      }
    });
  }

  await actor.createEmbeddedDocuments("Item", items);
  const wm = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds?.max) || 0;
  const infTotal = actor.system.characteristics?.inf?.total ?? 0;
  await actor.update({
    "system.wounds.max": wm + DP_MIGHT.wounds,
    "system.dp.ascended": true,
    "system.dp.favor": Math.floor(infTotal / 20)
  });
  await sheet._dpCard(`⛧ ВОЗВЫШЕНИЕ — ${esc(actor.name)}`, [
    `<i>Смертная оболочка сброшена. Дух вплетён в ткань ${sheet._god.key === "undivided" ? "Пантеона" : esc(sheet._god.gen)}.</i>`,
    `Демоническая Мощь: <b>+10 S</b>, <b>+10 T</b>, союзная <b>${esc(DP_CHAR_LABELS[ally])} +10</b>, <b>+20 Ран</b>.`,
    "Демоническая Природа: Daemonic(+4), Unnatural S/T(+3), Size(2), Fear(3) — применены к Поглощению/бонусам автоматически.",
    `Стартовый Фавор: <b>${Math.floor(infTotal / 20)}</b> (1 за каждые полные 20 Бесчестия).`
  ]);
}

export async function undoDemonPrinceAscension(sheet) {
  const actor = sheet.actor;
  if (!actor.system.dp?.ascended) return ui.notifications.info("Возвышение не проведено.");
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Откатить Возвышение" },
    classes: ["warhammer-dbc", "wh-holo"],
    rejectClose: false,
    content: "<p>Удалить авто-Трейты Возвышения (Мощь + Природа) и вернуть −20 Ран? Купленные Дары не затрагиваются.</p>"
  }).catch(() => false);
  if (!ok) return;
  const ids = actor.items.filter(i => i.getFlag("warhammer-dbc", "dpAscension")).map(i => i.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
  const wm = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds?.max) || 0;
  await actor.update({
    "system.wounds.max": Math.max(0, wm - DP_MIGHT.wounds),
    "system.dp.ascended": false
  });
  ui.notifications.info("Возвышение откачено: авто-Трейты удалены.");
}
