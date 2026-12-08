// module/sheets/character/listeners/advance.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindAdvance.call(sheet, html) — `this` = лист.
import {
  applyRacialAffinity, aptitudeCat, charAffinityCat, charAptitudeSet, charCostXP,
  crystalMindInsanity, hasCrystalMind, isDaemonPsyniscienceLocked, isPsyniscienceRankBlocked, resolveTalentAptitudes, skillCostXP,
  specialTalentCostXP, talentAffinityCat, talentCostXP, virtueCatForItem
} from "../../../constants/advancement.mjs";
import { forbiddenCor, friendlier, pathSkillStatus } from "../../../constants/aeldari-path-engine.mjs";
import { APTITUDES, CHARACTERISTICS, aptitudeKey } from "../../../constants/characteristics.mjs";
export { crystalMindInsanity, hasCrystalMind, isDaemonPsyniscienceLocked, isPsyniscienceRankBlocked };
import { cultureCat } from "../../../constants/legions.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../../../constants/skills.mjs";
import { psyRatingTalentCost } from "../../../helpers/toad-rules.mjs";
import { affilEntry } from "../../../loyalists/throne.mjs";
import { Dialog, cultFxOf, talentGroupOf } from "../shared.mjs";
import { esc } from "../../../helpers/html.mjs";
import { openContextMenu, closeContextMenu } from "../../v2/dom-compat.mjs";

function loyalAffilFriendly(actor, name) {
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

function notifyCrystalMindInsanity(actor, gain, label) {
  if (!gain || gain <= 0) return;
  const msg = `Кристальный Разум: +${gain} Безумия за враждебное продвижение (${label})`;
  globalThis.ui?.notifications?.info?.(msg);
  if (globalThis.ChatMessage?.create) {
    ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-path-card forbidden"><b>Кристальный Разум</b><div>Кристальный Разум: <b>+${gain} Безумия</b> за враждебное продвижение (${esc(label)}).</div></div>`
    });
  }
}

export function bindAdvance(html) {
  // ── Редактирование характеристик ──────────────────────────────────────
  html.find(".char-input").change(ev => {
    const el = ev.currentTarget;
    this.actor.update({
      [`system.characteristics.${el.dataset.char}.${el.dataset.field}`]: parseInt(el.value) || 0
    });
  });
  // Уровень улучшения → накопительная авто-цена по склонностям (стр. 23-24).
  // Цена = сумма шагов +5..+25 до выбранного уровня (категория по совпадению склонностей).
  const CHAR_IMP_STEPS = { none: 0, simple: 1, average: 2, trained: 3, significant: 4, expert: 5 };
  // grantedImp — бесплатный уровень улучшения от архетипа/расы (кнопка ★):
  // опыт считается только за ступени ВЫШЕ выданного, как и у навыков.
  const charImpCost = (charKey, improvement, grantedImp) => {
    const apts  = charAptitudeSet(this.actor.system.aptitudes);
    const steps = CHAR_IMP_STEPS[improvement] ?? 0;
    const floor = CHAR_IMP_STEPS[grantedImp ?? this.actor.system.characteristics?.[charKey]?.grantedImp] ?? 0;
    let sum = 0;
    for (let i = Math.max(floor, 0); i < steps; i++) sum += charCostXP(i, charKey, apts, this.actor);
    return sum;
  };
  html.find(".char-improvement-select").change(ev => {
    const el = ev.currentTarget;
    const charKey = el.dataset.char;
    const prevImp = this.actor.system.characteristics?.[charKey]?.improvement || "none";
    const grantedImp = this.actor.system.characteristics?.[charKey]?.grantedImp || "none";
    const prevEff = Math.max(CHAR_IMP_STEPS[prevImp] ?? 0, CHAR_IMP_STEPS[grantedImp] ?? 0);
    const nextSteps = CHAR_IMP_STEPS[el.value] ?? 0;
    const upd = {
      [`system.characteristics.${charKey}.improvement`]: el.value,
      [`system.characteristics.${charKey}.cost`]: charImpCost(charKey, el.value)
    };
    if (nextSteps > prevEff && hasCrystalMind(this.actor)) {
      const cat = charAffinityCat(charKey, charAptitudeSet(this.actor.system.aptitudes), this.actor);
      if (cat === "enemy") {
        let insGain = 0;
        for (let s = prevEff + 1; s <= nextSteps; s++) insGain += crystalMindInsanity("char", s);
        if (insGain > 0) {
          upd["system.insanity.value"] = (Number(this.actor.system.insanity?.value) || 0) + insGain;
          notifyCrystalMindInsanity(this.actor, insGain, CHARACTERISTICS[charKey]?.label || charKey);
        }
      }
    }
    // Ставим уровень И авто-цену (можно затем поправить вручную в поле «Цена»).
    this.actor.update(upd);
  });
  html.find(".char-cost-input").change(ev => {
    const el      = ev.currentTarget;
    const charKey = el.dataset.char;
    const cost    = parseInt(el.value) || 0;
    this.actor.update({ [`system.characteristics.${charKey}.cost`]: cost });
  });

  // ── Ручная пометка «выдано архетипом» (★) ────────────────────────────
  // Мастер выдаёт бесплатное автоматически (grantedRank/grantedImp), но то,
  // что вписано руками, считалось купленным: обнулённая цена возвращалась при
  // следующей смене ранга. Кнопка ★ фиксирует текущий уровень как бесплатный.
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
      [`system.characteristics.${charKey}.cost`]: charImpCost(charKey, imp, nextGranted)
    });
  });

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
      [`system.skills.${key}.cost`]: skillCumCost(SKILLS_DEF[key], rank, null, nextGranted, { skill: key })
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
      // Снимаем ★ → талант считается купленным, цена по склонностям (стр. 23-24).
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
    e.cost = skillCumCost(GROUP_SKILLS_DEF[gk], rank, e.char, e.grantedRank, { group: gk, specialty: e.specialty || "", spec: e.specialty || "" });
    this.actor.update({ [`system.groupSkills.${gk}`]: entries });
  });

  // Ранг навыка → накопительная авто-цена по склонностям (стр. 23-24, 57).
  // grantedRank — бесплатный базовый уровень от архетипа/расы (стр. 5-21): опыт
  // тратится только за ступени ВЫШЕ выданного (иначе раздувалась трата).
  const SKILL_RANK_STEPS = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4 };
  const skillCatFor = (def, entryChar, id = null) => {
    const apts  = charAptitudeSet(this.actor.system.aptitudes);
    const itemApts = [entryChar || def?.char, def?.apt2].filter(Boolean);
    const skillName = def?.label || def?.name || "";
    const _cc = cultureCat("skill", skillName, "", cultFxOf(this.actor))
      || (loyalAffilFriendly(this.actor, skillName) ? "ally" : null);
    // Пуританин (Книга Трона Revised, стр. 13): Forbidden Lore (Daemons, Warp, Heresy) всегда враждебны.
    const specTxt = typeof id === "object" ? `${id?.group || ""} ${id?.specialty || id?.spec || ""} ${id?.skill || ""}` : String(id || "");
    const puritanHostile = this.actor.system.alignment === "loyalist" && this.actor.system.loyalMindset === "puritan"
      && /Forbidden Lore|Запретн/i.test(`${skillName} ${specTxt}`) && /Daemons|Warp|Heresy|Демон|Варп|Ерес/i.test(`${specTxt} ${skillName}`);
    let cat = puritanHostile ? "enemy" : (_cc || (def?.alwaysFriendly ? "ally" : aptitudeCat(apts, itemApts)));
    if (!puritanHostile && !_cc) {
      cat = applyRacialAffinity(cat, this.actor, "skill", id || skillName);
    }
    // Дружественный навык текущего Пути Аэльдари — на ступень дружественнее (Книга Аэльдари).
    if (id && pathSkillStatus(this.actor.system, id).friendly) cat = friendlier(cat);
    return { cat, itemApts, apts };
  };
  const skillCumCost = (def, rank, entryChar, grantedRank, id = null) => {
    const { cat, itemApts, apts } = skillCatFor(def, entryChar, id);
    const steps  = SKILL_RANK_STEPS[rank] ?? 0;
    const floor  = SKILL_RANK_STEPS[grantedRank] ?? 0;
    let sum = 0;
    for (let i = Math.max(floor, 0); i < steps; i++) sum += skillCostXP(i, itemApts, apts, cat);
    return sum;
  };
  const crystalSkillInsanity = (def, entryChar, id, oldRank, grantedRank, newRank) => {
    if (!hasCrystalMind(this.actor)) return 0;
    const prevEff = Math.max(SKILL_RANK_STEPS[oldRank] ?? 0, SKILL_RANK_STEPS[grantedRank] ?? 0);
    const nextSteps = SKILL_RANK_STEPS[newRank] ?? 0;
    if (nextSteps <= prevEff) return 0;
    const { cat } = skillCatFor(def, entryChar, id);
    if (cat !== "enemy") return 0;
    let gain = 0;
    for (let s = prevEff + 1; s <= nextSteps; s++) gain += crystalMindInsanity("skill", s);
    return gain;
  };
  // Запретный навык текущего Пути: за каждую взятую ступень 1+X Порчи (Книга Аэльдари).
  const RANK_KEYS = ["untrained", "knows", "trained", "veteran", "expert"];
  const forbiddenCorFor = async (id, label, oldRank, newRank) => {
    const o = RANK_KEYS.indexOf(oldRank || "untrained"), n = RANK_KEYS.indexOf(newRank || "untrained");
    if (n <= o) return null;
    const st = pathSkillStatus(this.actor.system, id);
    if (!st.forbidden) return null;
    let gain = 0; for (let r = o + 1; r <= n; r++) gain += forbiddenCor(RANK_KEYS[r]);
    ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `<div class="wh-path-card forbidden"><b>Запретный навык: ${esc(label)}</b><div>Путь «${esc(st.sources.join(", "))}» запрещает этот навык — <b>+${gain} Порчи</b> (снимается медитацией вдвое дороже).</div></div>` });
    return gain;
  };

  // ── Навыки (Shift+клик — мгновенный бросок ±0) ────────────────────────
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

  html.find(".skill-rank-select").change(ev => {
    const el = ev.currentTarget;
    const key = el.dataset.skill;
    const oldRank = this.actor.system.skills?.[key]?.rank || "untrained";
    if (isPsyniscienceRankBlocked(this.actor, key, el.value)) {
      el.value = oldRank;
      ui.notifications.warn("Варп-чутье (Демонический мир): без черты «Псайкер» навык Psyniscience нельзя прокачивать выше +0.");
      return;
    }
    const granted = this.actor.system.skills?.[key]?.grantedRank || "untrained";
    const def = SKILLS_DEF[key];
    const upd = {
      [`system.skills.${key}.rank`]: el.value,
      [`system.skills.${key}.cost`]: skillCumCost(def, el.value, null, granted, { skill: key })
    };
    const insGain = crystalSkillInsanity(def, null, { skill: key }, oldRank, granted, el.value);
    if (insGain > 0) {
      upd["system.insanity.value"] = (Number(this.actor.system.insanity?.value) || 0) + insGain;
      notifyCrystalMindInsanity(this.actor, insGain, def?.label || key);
    }
    forbiddenCorFor({ skill: key }, def?.label || key, oldRank, el.value).then(gain => {
      if (gain) upd["system.corruption.value"] = (this.actor.system.corruption?.value || 0) + gain;
      this.actor.update(upd);
    });
  });
  html.find(".skill-cost-input").change(ev => {
    const el = ev.currentTarget;
    this.actor.update({ [`system.skills.${el.dataset.skill}.cost`]: parseInt(el.value) || 0 });
  });

  // ── Групповые навыки ──────────────────────────────────────────────────
  html.find(".add-group-skill").click(ev => {
    ev.preventDefault(); ev.stopPropagation();
    this._addGroupSkill(ev.currentTarget.dataset.group);
  });
  html.find(".group-skill-rank-select").change(ev => {
    const el      = ev.currentTarget;
    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[el.dataset.group] ?? []);
    const idx     = parseInt(el.dataset.index);
    let corGain = Promise.resolve(null);
    let insGain = 0;
    let groupLabel = el.dataset.group;
    if (entries[idx]) {
      const oldRank = entries[idx].rank;
      entries[idx].rank = el.value;
      const def = GROUP_SKILLS_DEF[el.dataset.group];
      const pid = { group: el.dataset.group, specialty: entries[idx].specialty || "", spec: entries[idx].specialty || "" };
      groupLabel = `${def?.label || el.dataset.group}${pid.spec ? ` (${pid.spec})` : ""}`;
      const granted = entries[idx].grantedRank || "untrained";
      entries[idx].cost = skillCumCost(def, el.value, entries[idx].char, granted, pid);
      insGain = crystalSkillInsanity(def, entries[idx].char, pid, oldRank, granted, el.value);
      corGain = forbiddenCorFor(pid, groupLabel, oldRank, el.value);
    }
    corGain.then(gain => {
      const upd = { [`system.groupSkills.${el.dataset.group}`]: entries };
      if (gain) upd["system.corruption.value"] = (this.actor.system.corruption?.value || 0) + gain;
      if (insGain > 0) {
        upd["system.insanity.value"] = (Number(this.actor.system.insanity?.value) || 0) + insGain;
        notifyCrystalMindInsanity(this.actor, insGain, groupLabel);
      }
      this.actor.update(upd);
    });
  });
  html.find(".group-skill-cost-input").change(ev => {
    const el      = ev.currentTarget;
    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[el.dataset.group] ?? []);
    const idx     = parseInt(el.dataset.index);
    if (entries[idx]) entries[idx].cost = parseInt(el.value) || 0;
    this.actor.update({ [`system.groupSkills.${el.dataset.group}`]: entries });
  });
  html.find(".group-skill-char-select").change(ev => {
    const el      = ev.currentTarget;
    const entries = foundry.utils.deepClone(this.actor.system.groupSkills?.[el.dataset.group] ?? []);
    const idx     = parseInt(el.dataset.index);
    if (entries[idx]) {
      entries[idx].char = el.value;
      if (entries[idx].rank && entries[idx].rank !== "untrained") {
        const def = GROUP_SKILLS_DEF[el.dataset.group];
        const pid = { group: el.dataset.group, specialty: entries[idx].specialty || "", spec: entries[idx].specialty || "" };
        entries[idx].cost = skillCumCost(def, entries[idx].rank, entries[idx].char, entries[idx].grantedRank || "untrained", pid);
      }
    }
    this.actor.update({ [`system.groupSkills.${el.dataset.group}`]: entries });
  });

  // Контекстное меню групповых навыков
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

  // ── Снаряжение ────────────────────────────────────────────────────────
  html.find(".add-item-btn").click(() => { this._showAddItemDialog(); });
  html.find(".rig-open-btn").click(() => { import("../../../apps/rig-manager.mjs").then(m => m.openRigManager(this.actor)); });

  // Кнопка «Хирургеон» на вкладке СНАРЯЖЕНИЕ (в заголовке категории и пустом состоянии).
  // Останавливаем всплытие (не сворачивает .gear-cat-head) и дубли с bindConditions при полном рендере.
  html.find(".bc-surgeon-btn").each((_, btn) => {
    if (!btn.closest?.(".gear-cog")) return;
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation?.();
      import("../../../apps/surgeon.mjs").then(m => m.openSurgeon(this.actor));
    });
  });

  // Быстрый переключатель «Установлен ↔ На складе» в таблице ИМПЛАНТЫ.
  html.find(".implant-toggle-install-btn").on("click", async ev => {
    ev.preventDefault();
    ev.stopPropagation();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return;
    const wasInstalled = Boolean(item.getFlag?.("warhammer-dbc", "installed"));
    if (wasInstalled) {
      await item.unsetFlag("warhammer-dbc", "installed");
      if (item.system?.shield?.status === "active" || item.system?.shield?.equipped) {
        const shPatch = { "system.shield.status": "inactive", "system.shield.equipped": false };
        if (!item.system.shield.isSpecialRating) shPatch["system.shield.currentRating"] = 0;
        await item.update(shPatch);
      }
      ui.notifications?.info(`Имплант извлечён (на складе): ${item.name}`);
    } else {
      await item.setFlag("warhammer-dbc", "installed", true);
      ui.notifications?.info(`🔧 Имплант установлен: ${item.name}`);
    }
  });

  // Добавление Черт/Талантов — через пикер с листа (группировка по типам,
  // поиск, описание по стрелке). ПКМ — создать пустую (для своих/книжных).
  html.find(".trait-add-btn").on("click", ev => { ev.preventDefault(); this._openItemPicker("trait"); });
  html.find(".trait-add-btn").on("contextmenu", async ev => {
    ev.preventDefault();
    const item = await Item.create({ name: "Новая черта", type: "trait" }, { parent: this.actor });
    item?.sheet?.render(true);
  });
  html.find(".talent-add-btn").on("click", ev => { ev.preventDefault(); this._openItemPicker("talent"); });
  html.find(".talent-add-btn").on("contextmenu", async ev => {
    ev.preventDefault();
    const item = await Item.create({ name: "Новый талант", type: "talent" }, { parent: this.actor });
    item?.sheet?.render(true);
  });

  // ＋ мутация / ＋ Дар — выбор КОНКРЕТНОЙ записи из таблиц книги.
  html.find(".gear-lib-btn").click(ev => { ev.preventDefault(); this._openGearPicker(); });

  html.find(".mutation-add-btn").click(async ev => {
    ev.preventDefault();
    if (ev.shiftKey) {   // Shift — пустая мутация с нуля
      const item = await Item.create({ name: "Новая мутация", type: "mutation" }, { parent: this.actor });
      return item?.sheet?.render(true);
    }
    this._openMutationPicker("common");
  });
  html.find(".godgift-add-btn").click(ev => {
    ev.preventDefault();
    this._openMutationPicker("gift");
  });

  // 🎲 Бросок по таблице Общих Мутаций (стр. 440). Бросок можно сдвинуть на
  // ±Inf.b (если мутация не от Провала) — спрашиваем модификатор.
  html.find(".mutation-roll-btn").click(async ev => {
    ev.preventDefault();
    await this._rollMutation();
  });
  html.find(".godgift-roll-btn").click(async ev => {
    ev.preventDefault();
    await this._rollGodGift();
  });

  // ── Склонности персонажа (Развитие) ────────────────────────────────────
  // Текущий список как массив (защита от случая, когда значение стало объектом)
  const getAptitudes = () => {
    const v = this.actor.system.aptitudes;
    if (Array.isArray(v)) return [...v];
    if (v && typeof v === "object") return Object.values(v);
    return [];
  };
  const recalcAptCosts = async () => {
    // Смена склонности → пересчёт цен характеристик, навыков, групповых навыков (стр. 24).
    const upd = {};
    for (const [k, c] of Object.entries(this.actor.system.characteristics || {}))
      if (c?.improvement && c.improvement !== "none")
        upd[`system.characteristics.${k}.cost`] = charImpCost(k, c.improvement, c.grantedImp || "none");
    for (const [k, s] of Object.entries(this.actor.system.skills || {}))
      if (s?.rank && s.rank !== "untrained") upd[`system.skills.${k}.cost`] = skillCumCost(SKILLS_DEF[k], s.rank, null, s.grantedRank || "untrained", { skill: k });
    for (const [gk, arr2] of Object.entries(this.actor.system.groupSkills || {})) {
      if (!Array.isArray(arr2) || !arr2.length) continue;
      const def = GROUP_SKILLS_DEF[gk];
      const nw = arr2.map(e => ({
        ...e,
        cost: (e?.rank && e.rank !== "untrained")
          ? skillCumCost(def, e.rank, e.char, e.grantedRank || "untrained", { group: gk, specialty: e.specialty || "", spec: e.specialty || "" })
          : (e.cost || 0)
      }));
      upd[`system.groupSkills.${gk}`] = nw;
    }
    if (Object.keys(upd).length) await this.actor.update(upd);
    // Пересчёт цен купленных талантов-предметов (стартовые с cost 0 не трогаем).
    const apts = charAptitudeSet(this.actor.system.aptitudes);
    const defs = { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF };
    const talUpd = this.actor.items
      // Psy Rating по «Жабьей Книге» стоит 200×PR на момент покупки — не пересчитываем.
      .filter(it => it.type === "talent" && it.system?.purchased && psyRatingTalentCost(this.actor, it.name) == null)
      .map(it => {
        // Mastery / Beyond Human считаем по склонностям привязанной Х-ки/Навыка
        // (aptSource), а не по записи компендиума (стр. 62).
        const a = it.system.aptSource
          ? resolveTalentAptitudes(it.name, it.system.aptitudes || [], it.system.aptSource, defs)
          : (it.system.aptitudes || []);
        const branch = talentGroupOf(it.name);
        const cultCat = cultureCat("talent", it.name, branch, cultFxOf(this.actor))
          || (loyalAffilFriendly(this.actor, it.name) ? "ally" : null)
          || virtueCatForItem(this.actor, it.system.god || it.system.virtue);
        const talOpts = { branch, name: it.name, alwaysHostile: !!it.system?.alwaysHostile, tier: it.system?.tier };
        const cost = specialTalentCostXP(this.actor, it.name, it)
          ?? talentCostXP(it.system.tier, a, apts, cultCat, this.actor, it.system.god || it.system.virtue, talOpts);
        return { _id: it.id, "system.cost": cost };
      });
    if (talUpd.length) await this.actor.updateEmbeddedDocuments("Item", talUpd);
  };
  html.find(".apt-char-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = [...new Set(getAptitudes().map(x => aptitudeKey(x)).filter(k => k && k !== "general"))];
    if (arr.length >= 8) {
      return ui.notifications.warn("У персонажа может быть не больше 8 склонностей (плюс «Общее» 9-й).");
    }
    // Первая незанятая склонность из списка (чтобы не плодить дубли/пустышки).
    const used = new Set(arr);
    const free = Object.keys(APTITUDES).find(k => k !== "general" && !used.has(k));
    if (!free) return;
    arr.push(free);
    await this.actor.update({ "system.aptitudes": arr });
    await recalcAptCosts();
  });
  html.find(".apt-char-remove").click(async ev => {
    ev.preventDefault();
    const idx = parseInt(ev.currentTarget.dataset.index);
    const arr = getAptitudes();
    arr.splice(idx, 1);
    await this.actor.update({ "system.aptitudes": arr });
    await recalcAptCosts();
  });
  html.find(".apt-char-select").on("change", async ev => {
    const changed = ev.currentTarget;
    const raw = [];
    html.find(".apt-char-select").each((_, el) => raw.push(aptitudeKey(el.value) || el.value));
    const seen = new Set();
    const clean = [];
    let dup = false;
    for (const k of raw) {
      if (!k || k === "general") continue;
      if (seen.has(k)) { dup = true; continue; }
      seen.add(k);
      clean.push(k);
    }
    if (dup) {
      ui.notifications.warn(`Склонность «${APTITUDES[changed.value] || changed.value}» уже выбрана.`);
      return this.render();
    }
    await this.actor.update({ "system.aptitudes": clean.slice(0, 8) });
    await recalcAptCosts();
  });

  // ── Стремления (стр. 22) ───────────────────────────────────────────────
  const getAspir = () => {
    const v = this.actor.system.aspirations;
    return Array.isArray(v) ? foundry.utils.deepClone(v) : [];
  };
  html.find(".aspir-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = getAspir();
    if (arr.length >= 3) return ui.notifications.warn("Стремлений можно взять не больше 3.");
    arr.push({ id: "" });
    await this.actor.update({ "system.aspirations": arr });
  });
  html.find(".aspir-remove").click(async ev => {
    ev.preventDefault();
    const arr = getAspir(); arr.splice(parseInt(ev.currentTarget.dataset.index), 1);
    await this.actor.update({ "system.aspirations": arr });
  });
  html.find(".aspir-select").on("change", async ev => {
    const i = parseInt(ev.currentTarget.dataset.index);
    const arr = getAspir(); if (!arr[i]) return;
    arr[i] = (ev.currentTarget.value === "__custom__")
      ? { custom: true, name: "", mods: "", desc: "" }
      : { id: ev.currentTarget.value };
    await this.actor.update({ "system.aspirations": arr });
  });
  html.find(".aspir-custom-name, .aspir-custom-mods").on("change", async ev => {
    const i = parseInt(ev.currentTarget.dataset.index);
    const arr = getAspir(); if (!arr[i]) return;
    arr[i].custom = true;
    if (ev.currentTarget.classList.contains("aspir-custom-name")) arr[i].name = ev.currentTarget.value;
    else arr[i].mods = ev.currentTarget.value;
    await this.actor.update({ "system.aspirations": arr });
  });

  // ── Таланты в Развитии (название + цена) ─────────────────────────────────
  const getAdvTalents = () => {
    const v = this.actor.system.advanceTalents;
    if (Array.isArray(v)) return foundry.utils.deepClone(v);
    if (v && typeof v === "object") return Object.values(v);
    return [];
  };
  html.find(".advtal-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = getAdvTalents();
    arr.push({ name: "", cost: 0 });
    await this.actor.update({ "system.advanceTalents": arr });
  });
  html.find(".advtal-remove").click(async ev => {
    ev.preventDefault();
    const idx = parseInt(ev.currentTarget.dataset.index);
    const arr = getAdvTalents();
    arr.splice(idx, 1);
    await this.actor.update({ "system.advanceTalents": arr });
  });
  // Удаление КУПЛЕННОГО таланта-предмета прямо из «Развития» (возврат опыта
  // происходит сам: actor.mjs суммирует system.cost предметов-талантов).
  html.find(".advtal-item-remove").click(async ev => {
    ev.preventDefault();
    const item = this.actor.items.get(ev.currentTarget.dataset.itemId);
    if (!item) return;
    const ok = await Dialog.confirm({
      title: "Удалить талант",
      content: `<p>Удалить <b>${esc(item.name)}</b> с листа? Потраченный опыт (${parseInt(item.system?.cost) || 0}) вернётся.</p>`
    });
    if (ok) await item.delete();
  });
  html.find(".advtal-input").on("change", async () => {
    const arr = [];
    html.find(".advtal-input").each((_, el) => {
      const i = parseInt(el.dataset.index);
      if (!arr[i]) arr[i] = { name: "", cost: 0 };
      if (el.dataset.field === "cost") arr[i].cost = parseInt(el.value) || 0;
      else                             arr[i].name = el.value;
    });
    await this.actor.update({ "system.advanceTalents": arr });
  });
}
