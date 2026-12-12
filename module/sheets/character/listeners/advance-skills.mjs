// module/sheets/character/listeners/advance-skills.mjs
// Слушатели вкладки «Развитие»: навыки, групповые навыки, их ★-пометки и контекстное меню.

import {
  applyRacialAffinity, aptitudeCat, charAptitudeSet,
  crystalMindInsanity, hasCrystalMind, isPsyniscienceRankBlocked, skillCostXP
} from "../../../constants/advancement.mjs";
import { forbiddenCor, friendlier, pathSkillStatus } from "../../../constants/aeldari-path-engine.mjs";
import { cultureCat } from "../../../constants/legions.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../../../constants/skills.mjs";
import { isImperialLoyalist } from "../../../constants/races.mjs";
import { cultFxOf } from "../shared.mjs";
import { esc } from "../../../helpers/html.mjs";
import { applyChatMode, chatMode } from "../../../helpers/utils.mjs";
import { openContextMenu, closeContextMenu } from "../../v2/dom-compat.mjs";
import { loyalAffilFriendly, notifyCrystalMindInsanity } from "./advance-chars.mjs";

export const SKILL_RANK_STEPS = Object.freeze({
  untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4
});
const RANK_KEYS = ["untrained", "knows", "trained", "veteran", "expert"];

export function skillCatFor(actor, def, entryChar, id = null) {
  const apts = charAptitudeSet(actor.system.aptitudes);
  const itemApts = [entryChar || def?.char, def?.apt2].filter(Boolean);
  const skillName = def?.label || def?.name || "";
  const _cc = cultureCat("skill", skillName, "", cultFxOf(actor))
    || (loyalAffilFriendly(actor, skillName) ? "ally" : null);
  // Пуританин (Книга Трона Revised, стр. 13): Forbidden Lore (Daemons, Warp, Heresy) всегда враждебны.
  const specTxt = typeof id === "object"
    ? `${id?.group || ""} ${id?.specialty || id?.spec || ""} ${id?.skill || ""}`
    : String(id || "");
  const puritanHostile = isImperialLoyalist(actor) && actor.system.loyalMindset === "puritan"
    && /Forbidden Lore|Запретн/i.test(`${skillName} ${specTxt}`)
    && /Daemons|Warp|Heresy|Демон|Варп|Ерес/i.test(`${specTxt} ${skillName}`);
  let cat = puritanHostile ? "enemy" : (_cc || (def?.alwaysFriendly ? "ally" : aptitudeCat(apts, itemApts)));
  if (!puritanHostile && !_cc) {
    cat = applyRacialAffinity(cat, actor, "skill", id || skillName);
  }
  if (id && pathSkillStatus(actor.system, id).friendly) cat = friendlier(cat);
  return { cat, itemApts, apts };
}

export function skillCumCostFor(actor, def, rank, entryChar, grantedRank, id = null) {
  const { cat, itemApts, apts } = skillCatFor(actor, def, entryChar, id);
  const steps = SKILL_RANK_STEPS[rank] ?? 0;
  const floor = SKILL_RANK_STEPS[grantedRank] ?? 0;
  let sum = 0;
  for (let i = Math.max(floor, 0); i < steps; i++) sum += skillCostXP(i, itemApts, apts, cat);
  return sum;
}

function crystalSkillInsanityFor(actor, def, entryChar, id, oldRank, grantedRank, newRank) {
  if (!hasCrystalMind(actor)) return 0;
  const prevEff = Math.max(SKILL_RANK_STEPS[oldRank] ?? 0, SKILL_RANK_STEPS[grantedRank] ?? 0);
  const nextSteps = SKILL_RANK_STEPS[newRank] ?? 0;
  if (nextSteps <= prevEff) return 0;
  const { cat } = skillCatFor(actor, def, entryChar, id);
  if (cat !== "enemy") return 0;
  let gain = 0;
  for (let s = prevEff + 1; s <= nextSteps; s++) gain += crystalMindInsanity("skill", s);
  return gain;
}

function calcForbiddenCor(actor, id, oldRank, newRank) {
  const o = RANK_KEYS.indexOf(oldRank || "untrained");
  const n = RANK_KEYS.indexOf(newRank || "untrained");
  if (n <= o) return null;
  const st = pathSkillStatus(actor.system, id);
  if (!st.forbidden) return null;
  let gain = 0;
  for (let r = o + 1; r <= n; r++) gain += forbiddenCor(RANK_KEYS[r]);
  return { gain, sources: st.sources };
}

function notifyForbiddenCor(actor, label, cor) {
  if (!cor?.gain || !globalThis.ChatMessage?.create) return;
  ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-path-card forbidden"><b>Запретный навык: ${esc(label)}</b><div>Путь «${esc(cor.sources.join(", "))}» запрещает этот навык — <b>+${cor.gain} Порчи</b> (снимается медитацией вдвое дороже).</div></div>`
  }, chatMode()));
}

export function bindAdvanceSkills(html) {
  html.find(".grant-toggle[data-skill]").click(ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.skill;
    const sk  = this.actor.system.skills?.[key] || {};
    const rank = sk.rank || "untrained";
    const on   = (sk.grantedRank || "untrained") !== "untrained";
    const nextGranted = on ? "untrained" : rank;
    if (!on && rank === "untrained")
      return ui.notifications.warn("Сначала выберите ранг навыка, потом помечайте его как выданный.");
    this.actor.update({
      [`system.skills.${key}.grantedRank`]: nextGranted,
      [`system.skills.${key}.cost`]: skillCumCostFor(this.actor, SKILLS_DEF[key], rank, null, nextGranted, { skill: key })
    });
  });

  html.find(".grant-toggle[data-group]").click(ev => {
    ev.preventDefault();
    const el      = ev.currentTarget;
    const gk      = el.dataset.group;
    const idx     = parseInt(el.dataset.index);
    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[gk] ?? []);
    const e = entries[idx]; if (!e) return;
    const rank = e.rank || "untrained";
    const on   = (e.grantedRank || "untrained") !== "untrained";
    if (!on && rank === "untrained")
      return ui.notifications.warn("Сначала выберите ранг навыка, потом помечайте его как выданный.");
    e.grantedRank = on ? "untrained" : rank;
    e.cost = skillCumCostFor(this.actor, GROUP_SKILLS_DEF[gk], rank, e.char, e.grantedRank, { group: gk, specialty: e.specialty || "", spec: e.specialty || "" });
    this.actor.update({ [`system.groupSkills.${gk}`]: entries });
  });

  // Навыки (Shift+клик — мгновенный бросок ±0).
  html.find(".skill-roll").click(ev => {
    const fast    = Boolean(ev.shiftKey);
    const isGroup = ev.currentTarget.dataset.group === "true";
    if (isGroup) {
      const groupKey = ev.currentTarget.dataset.groupkey;
      const idx      = parseInt(ev.currentTarget.dataset.index);
      const entry    = this.actor.system.groupSkills?.[groupKey]?.[idx];
      const def      = GROUP_SKILLS_DEF[groupKey];
      if (!entry || !def) return;
      this._rollSkill(`${def.label}: ${entry.specialty}`, entry.total ?? -20, entry.char || def.char, { fast });
    } else {
      const key = ev.currentTarget.dataset.skill;
      const def = SKILLS_DEF[key];
      const sk  = this.actor.system.skills?.[key];
      this._rollSkill(def?.label ?? key, sk?.total ?? -20, def?.char ?? "ag", { fast });
    }
  });

  html.find(".wounds-heal-btn").click(() => this._showHealingDialog());
  html.find(".pain-absorb-btn").click(() => this._painChange(+1, "absorb"));
  html.find(".pain-spend-btn").click(() => this._painChange(-1, "spend"));
  html.find(".pain-soulburn-btn").click(() => this._painSoulBurn());

  html.find(".skill-rank-select").change(async ev => {
    ev.stopPropagation();
    const el = ev.currentTarget;
    const key = el.dataset.skill;
    const nextRank = el.value;
    const oldRank = this.actor.system.skills?.[key]?.rank || "untrained";
    if (isPsyniscienceRankBlocked(this.actor, key, nextRank)) {
      el.value = oldRank;
      ui.notifications.warn("Варп-чутье (Демонический мир): без черты «Псайкер» навык Psyniscience нельзя прокачивать выше +0.");
      return;
    }
    const granted = this.actor.system.skills?.[key]?.grantedRank || "untrained";
    const def = SKILLS_DEF[key];
    const label = def?.label || key;
    const upd = {
      [`system.skills.${key}.rank`]: nextRank,
      [`system.skills.${key}.cost`]: skillCumCostFor(this.actor, def, nextRank, null, granted, { skill: key })
    };
    const insGain = crystalSkillInsanityFor(this.actor, def, null, { skill: key }, oldRank, granted, nextRank);
    if (insGain > 0) upd["system.insanity.value"] = (Number(this.actor.system.insanity?.value) || 0) + insGain;
    const cor = calcForbiddenCor(this.actor, { skill: key }, oldRank, nextRank);
    if (cor?.gain) upd["system.corruption.value"] = (this.actor.system.corruption?.value || 0) + cor.gain;
    await this.actor.update(upd);
    if (cor?.gain) notifyForbiddenCor(this.actor, label, cor);
    if (insGain > 0) notifyCrystalMindInsanity(this.actor, insGain, label);
  });

  html.find(".skill-cost-input").change(ev => {
    ev.stopPropagation();
    const el = ev.currentTarget;
    this.actor.update({ [`system.skills.${el.dataset.skill}.cost`]: parseInt(el.value) || 0 });
  });

  // Групповые навыки.
  html.find(".add-group-skill").click(ev => {
    ev.preventDefault(); ev.stopPropagation();
    this._addGroupSkill(ev.currentTarget.dataset.group);
  });

  html.find(".group-skill-rank-select").change(async ev => {
    ev.stopPropagation();
    const el       = ev.currentTarget;
    const groupKey = el.dataset.group;
    const idx      = parseInt(el.dataset.index);
    const nextRank = el.value;
    const entries  = foundry.utils.deepClone(this.actor.system.groupSkills?.[groupKey] ?? []);
    let cor = null;
    let insGain = 0;
    let groupLabel = groupKey;
    if (entries[idx]) {
      const oldRank = entries[idx].rank;
      entries[idx].rank = nextRank;
      const def = GROUP_SKILLS_DEF[groupKey];
      const pid = { group: groupKey, specialty: entries[idx].specialty || "", spec: entries[idx].specialty || "" };
      groupLabel = `${def?.label || groupKey}${pid.spec ? ` (${pid.spec})` : ""}`;
      const granted = entries[idx].grantedRank || "untrained";
      entries[idx].cost = skillCumCostFor(this.actor, def, nextRank, entries[idx].char, granted, pid);
      insGain = crystalSkillInsanityFor(this.actor, def, entries[idx].char, pid, oldRank, granted, nextRank);
      cor = calcForbiddenCor(this.actor, pid, oldRank, nextRank);
    }
    const upd = { [`system.groupSkills.${groupKey}`]: entries };
    if (cor?.gain) upd["system.corruption.value"] = (this.actor.system.corruption?.value || 0) + cor.gain;
    if (insGain > 0) upd["system.insanity.value"] = (Number(this.actor.system.insanity?.value) || 0) + insGain;
    await this.actor.update(upd);
    if (cor?.gain) notifyForbiddenCor(this.actor, groupLabel, cor);
    if (insGain > 0) notifyCrystalMindInsanity(this.actor, insGain, groupLabel);
  });

  html.find(".group-skill-cost-input").change(ev => {
    ev.stopPropagation();
    const el      = ev.currentTarget;
    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[el.dataset.group] ?? []);
    const idx     = parseInt(el.dataset.index);
    if (entries[idx]) entries[idx].cost = parseInt(el.value) || 0;
    this.actor.update({ [`system.groupSkills.${el.dataset.group}`]: entries });
  });

  html.find(".group-skill-char-select").change(ev => {
    ev.stopPropagation();
    const el      = ev.currentTarget;
    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[el.dataset.group] ?? []);
    const idx     = parseInt(el.dataset.index);
    if (entries[idx]) {
      entries[idx].char = el.value;
      if (entries[idx].rank && entries[idx].rank !== "untrained") {
        const def = GROUP_SKILLS_DEF[el.dataset.group];
        const pid = { group: el.dataset.group, specialty: entries[idx].specialty || "", spec: entries[idx].specialty || "" };
        entries[idx].cost = skillCumCostFor(this.actor, def, entries[idx].rank, entries[idx].char, entries[idx].grantedRank || "untrained", pid);
      }
    }
    this.actor.update({ [`system.groupSkills.${el.dataset.group}`]: entries });
  });

  // Контекстное меню групповых навыков.
  html.find(".group-skill-entry-row").on("contextmenu", ev => {
    ev.preventDefault(); ev.stopPropagation();
    const rowEl    = ev.currentTarget;
    const groupKey = rowEl.dataset.group;
    const idx      = parseInt(rowEl.dataset.index);
    const x = Math.max(4, Math.min(ev.clientX, (window.innerWidth || 1200) - 180));
    const y = Math.max(4, Math.min(ev.clientY, (window.innerHeight || 800) - 90));
    const ctx = openContextMenu({
      html: `<div class="wh-context-menu">
        <div class="wh-ctx-item wh-ctx-rename">✏️ Переименовать</div>
        <div class="wh-ctx-item wh-ctx-delete">🗑️ Удалить</div>
      </div>`,
      x, y, delay: 50, escape: true
    });
    if (!ctx) return;
    ctx.menu.querySelector(".wh-ctx-rename")?.addEventListener("click", ev2 => {
      ev2.stopPropagation(); closeContextMenu();
      const entries = this.actor.system.groupSkills?.[groupKey] ?? [];
      const current = entries[idx]?.specialty ?? "";
      this._showRenameDialog(current).then(newName => {
        if (!newName || newName === current) return;
        const updated = foundry.utils.deepClone(this.actor.system.groupSkills?.[groupKey] ?? []);
        if (updated[idx]) updated[idx].specialty = newName;
        this.actor.update({ [`system.groupSkills.${groupKey}`]: updated });
      });
    });
    ctx.menu.querySelector(".wh-ctx-delete")?.addEventListener("click", ev2 => {
      ev2.stopPropagation(); closeContextMenu();
      const updated = foundry.utils.deepClone(this.actor.system.groupSkills?.[groupKey] ?? []);
      updated.splice(idx, 1);
      this.actor.update({ [`system.groupSkills.${groupKey}`]: updated });
    });
  });

  html.find(".skills-advance-scroll").on("scroll", () => {
    closeContextMenu();
  });
}
