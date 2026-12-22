import { readXpCost } from "../../../helpers/xp-cost.mjs";
// module/sheets/character/listeners/advance-chars.mjs
// Слушатели вкладки «Развитие»: характеристики, улучшения и пометки ★ (характеристики/таланты).

import {
  charAffinityCat, charAptitudeSet, charCostXP,
  crystalMindInsanity, hasCrystalMind, resolveTalentAptitudes,
  specialTalentCostXP, talentAffinityCat, talentCostXP, virtueCatForItem
} from "../../../constants/advancement.mjs";
import { CHARACTERISTICS } from "../../../constants/characteristics.mjs";
import { cultureCat } from "../../../constants/legions.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../../../constants/skills.mjs";
import { psyRatingTalentCost } from "../../../helpers/toad-rules.mjs";
import { affilEntry } from "../../../loyalists/throne.mjs";
import { cultFxOf, talentGroupOf } from "../shared.mjs";
import { esc } from "../../../helpers/html.mjs";
import { applyChatMode, chatMode } from "../../../helpers/utils.mjs";

export const CHAR_IMP_STEPS = Object.freeze({
  none: 0, simple: 1, average: 2, trained: 3, significant: 4, expert: 5
});

export function loyalAffilFriendly(actor, name) {
  const raw = String(actor?.system?.loyalAffil || "");
  if (!raw || !name) return false;
  const idx = raw.indexOf(":");
  if (idx < 0) return false;
  const entry = affilEntry(raw.slice(0, idx), raw.slice(idx + 1));
  if (!entry?.friendly) return false;
  const low = String(name).toLowerCase();
  return String(entry.friendly).split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
    .some(tok => low.includes(tok) || tok.includes(low.split(" / ")[0].trim()));
}

export function notifyCrystalMindInsanity(actor, gain, label) {
  if (!gain || gain <= 0) return;
  const msg = `Кристальный Разум: +${gain} Безумия за враждебное продвижение (${label})`;
  globalThis.ui?.notifications?.info?.(msg);
  if (globalThis.ChatMessage?.create) {
    ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-path-card forbidden"><b>Кристальный Разум</b><div>Кристальный Разум: <b>+${gain} Безумия</b> за враждебное продвижение (${esc(label)}).</div></div>`
    }, chatMode()));
  }
}

export function charImpCostFor(actor, charKey, improvement, grantedImp) {
  const apts  = charAptitudeSet(actor.system.aptitudes);
  const steps = CHAR_IMP_STEPS[improvement] ?? 0;
  const floor = CHAR_IMP_STEPS[grantedImp ?? actor.system.characteristics?.[charKey]?.grantedImp] ?? 0;
  let sum = 0;
  for (let i = Math.max(floor, 0); i < steps; i++) sum += charCostXP(i, charKey, apts, actor);
  return sum;
}

export function bindAdvanceChars(html) {
  html.find(".char-input").change(ev => {
    ev.stopPropagation();
    const el = ev.currentTarget;
    this.actor.update({
      [`system.characteristics.${el.dataset.char}.${el.dataset.field}`]: parseInt(el.value) || 0
    });
  });

  // Уровень улучшения → накопительная авто-цена по склонностям (стр. 23-24).
  html.find(".char-improvement-select").change(async ev => {
    ev.stopPropagation();
    const el = ev.currentTarget;
    const charKey = el.dataset.char;
    const nextVal = el.value;
    const prevImp = this.actor.system.characteristics?.[charKey]?.improvement || "none";
    const grantedImp = this.actor.system.characteristics?.[charKey]?.grantedImp || "none";
    const prevEff = Math.max(CHAR_IMP_STEPS[prevImp] ?? 0, CHAR_IMP_STEPS[grantedImp] ?? 0);
    const nextSteps = CHAR_IMP_STEPS[nextVal] ?? 0;
    const upd = {
      [`system.characteristics.${charKey}.improvement`]: nextVal,
      [`system.characteristics.${charKey}.cost`]: charImpCostFor(this.actor, charKey, nextVal)
    };
    let insGain = 0;
    if (nextSteps > prevEff && hasCrystalMind(this.actor)) {
      const cat = charAffinityCat(charKey, charAptitudeSet(this.actor.system.aptitudes), this.actor);
      if (cat === "enemy") {
        for (let s = prevEff + 1; s <= nextSteps; s++) insGain += crystalMindInsanity("char", s);
        if (insGain > 0) {
          upd["system.insanity.value"] = (Number(this.actor.system.insanity?.value) || 0) + insGain;
        }
      }
    }
    await this.actor.update(upd);
    if (insGain > 0) {
      notifyCrystalMindInsanity(this.actor, insGain, CHARACTERISTICS[charKey]?.label || charKey);
    }
  });

  html.find(".char-cost-input").change(ev => {
    ev.stopPropagation();
    const el      = ev.currentTarget;
    const charKey = el.dataset.char;
    const cost    = readXpCost(el, this.actor.system.characteristics[charKey]?.cost);
    if (cost === null) return;
    this.actor.update({ [`system.characteristics.${charKey}.cost`]: cost });
  });

  // Ручная пометка «выдано архетипом» (★) для характеристик.
  html.find(".grant-toggle[data-char]").click(ev => {
    ev.preventDefault();
    const charKey = ev.currentTarget.dataset.char;
    const c   = this.actor.system.characteristics?.[charKey] || {};
    const imp = c.improvement || "none";
    const on  = (c.grantedImp || "none") !== "none";
    const nextGranted = on ? "none" : imp;
    if (!on && imp === "none")
      return ui.notifications.warn("Сначала выберите уровень улучшения, потом помечайте его как выданный.");
    this.actor.update({
      [`system.characteristics.${charKey}.grantedImp`]: nextGranted,
      [`system.characteristics.${charKey}.cost`]: charImpCostFor(this.actor, charKey, imp, nextGranted)
    });
  });

  // ★ у таланта-предмета: «выдан архетипом» ↔ «куплен за опыт».
  html.find(".grant-toggle[data-talent]").click(async ev => {
    ev.preventDefault();
    const item = this.actor.items.get(ev.currentTarget.dataset.talent);
    if (!item) return;
    const cost = parseInt(item.system?.cost) || 0;
    const on   = !!item.system?.granted || (cost === 0 && !item.system?.purchased);
    if (on) {
      const apts = charAptitudeSet(this.actor.system.aptitudes);
      const a = item.system.aptSource
        ? resolveTalentAptitudes(item.name, item.system.aptitudes || [], item.system.aptSource,
            { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF })
        : (item.system.aptitudes || []);
      const branch = talentGroupOf(item.name);
      const cultCat = cultureCat("talent", item.name, branch, cultFxOf(this.actor))
        || (loyalAffilFriendly(this.actor, item.name) ? "ally" : null)
        || virtueCatForItem(this.actor, item.system.god || item.system.virtue);
      const talOpts = { branch, name: item.name, alwaysHostile: !!item.system?.alwaysHostile, tier: item.system?.tier };
      await item.update({
        "system.granted": false, "system.purchased": true,
        "system.cost": psyRatingTalentCost(this.actor, item.name, true)
          ?? specialTalentCostXP(this.actor, item.name, item)
          ?? talentCostXP(item.system.tier, a, apts, cultCat, this.actor, item.system.god || item.system.virtue, talOpts)
      });
      if (hasCrystalMind(this.actor)) {
        const cat = talentAffinityCat(a, apts, cultCat, this.actor, item.system.god || item.system.virtue, talOpts);
        if (cat === "enemy") {
          const insGain = crystalMindInsanity("talent", item.system?.tier || 1);
          if (insGain > 0) {
            await this.actor.update({
              "system.insanity.value": (Number(this.actor.system.insanity?.value) || 0) + insGain
            });
            notifyCrystalMindInsanity(this.actor, insGain, item.name);
          }
        }
      }
    } else {
      await item.update({ "system.granted": true, "system.purchased": false, "system.cost": 0 });
    }
  });
}
