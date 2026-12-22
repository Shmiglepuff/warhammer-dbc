// module/apps/gm-console/adapter-actions.mjs
// Урон/исцеление, состояния, награды, трофеи, импровизированные NPC, палитра игрока, мини-статблок и телепорт.

import { isAeldariBranch } from "../../constants/aeldari-branches.mjs";
import { fastLearnerPctFromActor, applyFastLearnerXp } from "../../constants/fast-learner.mjs";
import { WH_STATUSES } from "../../combat/statuses.mjs";
import { applyDamageToActor } from "../../combat/damage/apply-character.mjs";
import { executeQuickAttack } from "../../combat/auto-combat/quick-attack.mjs";
import { execSceneTeleport } from "../nexus/teleport.mjs";
import { resolveSheetItemIcon } from "../../helpers/hud-icons.mjs";
import { SYS, esc, safeImg, signedMod, randomId } from "./util.mjs";
import { postSimpleCard } from "./cards.mjs";
import {
  STATUS_BY_ID,
  resolveStatusId,
  getPartyActors,
  computeSkillInfo,
  getSkillsList,
  rollSkillCheck
} from "./adapter-skills.mjs";
import { rollBuiltin40kTable } from "./adapter-tables.mjs";

/** 6. Применение урона (прямой или через полный движок applyDamageToActor). */
export async function applyDamage(actor, dmgData) {
  if (!actor) return null;
  if (dmgData?.direct) {
    const amt = Math.max(0, Math.round(Number(dmgData.amount) || 0));
    if (!amt) return null;
    if (actor.type === "horde") {
      const cur = Number(actor.system?.magnitude?.value) || 0;
      return actor.update({ "system.magnitude.value": Math.max(0, cur - amt) });
    }
    if (actor.type === "vehicle") {
      const cur = Number(actor.system?.structure?.value) || 0;
      return actor.update({ "system.structure.value": Math.max(0, cur - amt) });
    }
    if (actor.type === "ship") {
      const cur = Number(actor.system?.hullIntegrity?.value) || 0;
      return actor.update({ "system.hullIntegrity.value": Math.max(0, cur - amt) });
    }
    const cur = Number(actor.system?.wounds?.value) || 0;
    const crit = Number(actor.system?.wounds?.critical) || 0;
    const nextW = Math.max(0, cur - amt);
    const overflow = Math.max(0, amt - cur);
    return actor.update({
      "system.wounds.value": nextW,
      ...(overflow > 0 ? { "system.wounds.critical": crit + overflow } : {})
    });
  }
  return applyDamageToActor(actor, {
    rawDamage: Number(dmgData?.rawDamage ?? dmgData?.amount) || 0,
    penetration: Number(dmgData?.penetration ?? dmgData?.pen) || 0,
    damageType: dmgData?.damageType || "impact",
    hitLocation: dmgData?.hitLocation || "Торс",
    weaponName: dmgData?.weaponName || "Пульт Ведущего",
    attackerName: dmgData?.attackerName || "Ведущий",
    ignoreArmor: Boolean(dmgData?.ignoreArmor),
    unsoakable: Boolean(dmgData?.unsoakable),
    ignoreShield: Boolean(dmgData?.ignoreShield)
  });
}

/** 7. Исцеление (Раны / Магнитуда / Корпус + опционально Усталость / Крит). */
export async function applyHealing(actor, amount, { clearFatigue = false, clearCrit = false } = {}) {
  if (!actor) return null;
  const amt = Math.max(0, Math.round(Number(amount) || 0));
  if (actor.type === "horde") {
    const cur = Number(actor.system?.magnitude?.value) || 0;
    const max = Number(actor.system?.magnitude?.start) || cur;
    return actor.update({ "system.magnitude.value": Math.min(max, cur + amt) });
  }
  if (actor.type === "vehicle") {
    const cur = Number(actor.system?.structure?.value) || 0;
    const max = Number(actor.system?.structure?.max) || cur;
    return actor.update({ "system.structure.value": Math.min(max, cur + amt) });
  }
  if (actor.type === "ship") {
    const cur = Number(actor.system?.hullIntegrity?.value) || 0;
    const max = Number(actor.system?.derived?.hullIntegrityMax) || Number(actor.system?.hullIntegrity?.max) || cur;
    return actor.update({ "system.hullIntegrity.value": Math.min(max, cur + amt) });
  }
  const cur = Number(actor.system?.wounds?.value) || 0;
  const max = Number(actor.system?.wounds?.max) || cur;
  const upd = { "system.wounds.value": Math.min(max, cur + amt) };
  if (clearCrit) upd["system.wounds.critical"] = 0;
  if (clearFatigue) {
    upd["system.fatigue.value"] = 0;
    if (actor.system?.conditions) upd["system.conditions.fatigued"] = false;
  }
  return actor.update(upd);
}

/** 8. Список статусов и переключение состояния (синхронизировано с WH_STATUSES). */
export function getConditions() {
  return WH_STATUSES;
}

export async function toggleCondition(actor, rawStatusId, forceActive = null, rounds = 0) {
  if (!actor) return false;
  const id = STATUS_BY_ID.has(rawStatusId) ? rawStatusId : resolveStatusId(rawStatusId);
  if (!id) return false;
  const st = STATUS_BY_ID.get(id);
  const cond = actor.system?.conditions;

  if (id === "fatigued" && actor.system?.fatigue) {
    const cur = Number(actor.system.fatigue.value) || 0;
    const nextOn = forceActive === null ? cur <= 0 : Boolean(forceActive);
    await actor.update({
      "system.fatigue.value": nextOn ? Math.max(1, cur + (rounds > 0 ? rounds : 1)) : 0,
      ...(cond ? { "system.conditions.fatigued": nextOn } : {})
    });
    return nextOn;
  }

  if (st?.key && cond) {
    const curOn = Boolean(cond[st.key]);
    const nextOn = forceActive === null ? !curOn : Boolean(forceActive);
    const upd = { [`system.conditions.${st.key}`]: nextOn };
    if (st.rounds) upd[`system.conditions.${st.rounds}`] = nextOn ? Math.max(1, Number(rounds) || 1) : 0;
    if (st.level) upd[`system.conditions.${st.level}`] = nextOn ? Math.max(1, Number(rounds) || 1) : 0;
    await actor.update(upd);
    return nextOn;
  }

  const has = actor.effects?.some?.(e => e.statuses?.has?.(id));
  const nextOn = forceActive === null ? !has : Boolean(forceActive);
  await actor.toggleStatusEffect?.(id, { active: nextOn, overlay: id === "dead" });
  return nextOn;
}

/** 9. Поля наград/ресурсов и массовое начисление отряду. */
export function getAwardFields() {
  return [
    { key: "xp", label: "Опыт (XP)", icon: "fa-solid fa-star" },
    { key: "pf", label: "Фактор Прибыли", icon: "fa-solid fa-coins" },
    { key: "fate", label: "Судьба / Бесчестье", icon: "fa-solid fa-crown" },
    { key: "corruption", label: "Порча", icon: "fa-solid fa-biohazard" },
    { key: "insanity", label: "Безумие", icon: "fa-solid fa-brain" }
  ];
}

export async function grantAward(actors, { xp = 0, pf = 0, fate = 0, corruption = 0, insanity = 0, reason = "", applyFastLearner = true, rewardId = "" } = {}) {
  const list = (actors || []).filter(Boolean);
  if (!list.length) return [];
  const summary = [];
  const recipientDetails = [];
  let anyFlApplied = false;
  for (const a of list) {
    if (rewardId && a.getFlag(SYS, "sessionRewardId") === rewardId) continue;
    const s = a.system || {};
    const upd = {};
    let grantedXp = Number(xp) || 0;
    let flPct = 0;
    if (grantedXp) {
      if (applyFastLearner && grantedXp > 0) {
        flPct = fastLearnerPctFromActor(a);
        const calc = applyFastLearnerXp(grantedXp, flPct);
        grantedXp = calc.total;
        if (calc.bonus !== 0) anyFlApplied = true;
      }
      upd["system.experience.total"] = Math.max(0, (Number(s.experience?.total) || 0) + grantedXp);
    }
    if (pf) upd["system.profitFactor"] = (Number(s.profitFactor) || 0) + Number(pf);
    if (fate) {
      if (!isAeldariBranch(s.race) && s.alignment === "heretic") {
        upd["system.infamyPoints"] = Math.max(0, (Number(s.infamyPoints) || 0) + Number(fate));
      } else {
        upd["system.fate.value"] = Math.max(0, (Number(s.fate?.value) || 0) + Number(fate));
      }
    }
    if (corruption) upd["system.corruption.value"] = Math.max(0, (Number(s.corruption?.value) || 0) + Number(corruption));
    if (insanity) upd["system.insanity.value"] = Math.max(0, (Number(s.insanity?.value) || 0) + Number(insanity));
    if (Object.keys(upd).length) {
      if (rewardId) upd[`flags.${SYS}.sessionRewardId`] = rewardId;
      await a.update(upd);
      if (rewardId && a.getFlag(SYS, "sessionRewardId") !== rewardId) continue;
      summary.push(a.name);
      recipientDetails.push(
        (flPct !== 0 && grantedXp > 0)
          ? `${a.name} (${signedMod(grantedXp)} XP · Fast Learner ${flPct > 0 ? "+" : ""}${flPct}%)`
          : (xp ? `${a.name} (${signedMod(grantedXp)} XP)` : a.name)
      );
    }
  }
  const bits = [
    xp ? `${signedMod(xp)} XP` : "",
    pf ? `${signedMod(pf)} ФП` : "",
    fate ? `${signedMod(fate)} Судьба/Бесч.` : "",
    corruption ? `${signedMod(corruption)} Порча` : "",
    insanity ? `${signedMod(insanity)} Безумие` : ""
  ].filter(Boolean);
  if (bits.length && summary.length) {
    const recText = anyFlApplied ? recipientDetails.join(", ") : summary.join(", ");
    await postSimpleCard(null, "Награда отряду", `<p><b>${esc(bits.join(" · "))}</b></p>${reason ? `<p class="gmc-muted">${esc(reason)}</p>` : ""}<p class="gmc-small">Получатели: ${esc(recText)}</p>`, {
      icon: "fa-solid fa-award",
      flags: { gmcReward: { xp, pf, fate, corruption, insanity, reason, actors: summary } }
    });
  }
  return summary;
}

/** 10. Извлечение трофеев с актёра (исключая природное оружие и системные черты). */
const LOOTABLE_TYPES = new Set(["weapon", "armor", "gear", "ammo", "drug", "tool", "cybernetic", "forcefield", "weaponMod", "armorMod"]);
const NATURAL_RE = /природн|естественн|когт|зуб|клык|жвал|хвост|щупальц|natural|claw|bite|fang/i;

export function extractLootFromActor(actor) {
  if (!actor) return [];
  const items = [...(actor.items || [])];
  const out = [];
  for (const it of items) {
    if (!LOOTABLE_TYPES.has(it.type)) continue;
    if (it.type === "weapon" && (it.system?.weaponClass === "natural" || NATURAL_RE.test(it.name || ""))) continue;
    const raw = typeof it.toObject === "function" ? it.toObject() : { name: it.name, type: it.type, img: it.img, system: it.system };
    delete raw._id;
    out.push({
      id: randomId(6),
      name: it.name,
      type: it.type,
      img: safeImg(resolveSheetItemIcon(it) || it.img),
      qty: Math.max(1, Number(it.system?.quantity ?? it.system?.qty) || 1),
      sourceActorUuid: actor.uuid,
      sourceItemId: it.id,
      itemData: raw
    });
  }
  return out;
}

/** 11. Создание импровизированного 40k NPC / Орды / Демона за 5 секунд. */
export const IMPROV_TIERS_40K = Object.freeze({
  minion:   { label: "Миньон (Культист / Грокс)", stat: 28, wounds: 8,  armor: 2, dmg: "1d10+2", pen: 0 },
  trooper:  { label: "Боец (Гвардеец / Пират)",   stat: 35, wounds: 12, armor: 4, dmg: "1d10+3", pen: 1 },
  veteran:  { label: "Ветеран (Скитарий / Наёмник)", stat: 44, wounds: 16, armor: 6, dmg: "1d10+5", pen: 3 },
  champion: { label: "Чемпион (Офицер / Инквизитор)", stat: 52, wounds: 22, armor: 8, dmg: "1d10+7", pen: 4 },
  astartes: { label: "Астартес / Избранный",      stat: 58, wounds: 28, armor: 10, dmg: "1d10+9", pen: 5 }
});

export async function createImprovNpc({
  name = "",
  tier = "trooper",
  faction = "Еретики",
  role = "ranged",
  placeToken = true,
  disposition = -1
} = {}) {
  const cfg = IMPROV_TIERS_40K[tier] || IMPROV_TIERS_40K.trooper;
  let finalName = String(name || "").trim();
  if (!finalName) {
    const nm = await rollBuiltin40kTable("name40k", { silent: true });
    finalName = `${nm?.title || "Неизвестный"} (${faction})`;
  }
  const baseStat = cfg.stat;
  const charData = (v) => ({ base: v, advance: 0, total: v, bonus: Math.floor(v / 10) });
  const ws = role === "melee" ? baseStat + 6 : baseStat - 2;
  const bs = role === "ranged" ? baseStat + 6 : baseStat - 4;
  const actorData = {
    name: finalName,
    type: "character",
    img: "icons/svg/mystery-man.svg",
    prototypeToken: { disposition, actorLink: false, name: finalName },
    system: {
      archetype: `${faction} · ${cfg.label}`,
      minorNpc: tier === "minion" || tier === "trooper",
      wounds: { value: cfg.wounds, max: cfg.wounds, critical: 0 },
      characteristics: {
        ws: charData(ws), bs: charData(bs), s: charData(baseStat), t: charData(baseStat),
        ag: charData(baseStat), int: charData(baseStat - 5), per: charData(baseStat),
        wp: charData(baseStat), fel: charData(baseStat - 8), inf: charData(20)
      },
      armor: { head: cfg.armor, body: cfg.armor, leftArm: cfg.armor, rightArm: cfg.armor, leftLeg: cfg.armor, rightLeg: cfg.armor }
    },
    items: [
      {
        name: role === "melee" ? "Цепной клинок (импров.)" : "Автоган / Лазган (импров.)",
        type: "weapon",
        system: {
          equipped: true,
          weaponClass: role === "melee" ? "melee" : "basic",
          damage: cfg.dmg,
          penetration: cfg.pen,
          damageType: role === "melee" ? "rending" : "impact",
          range: role === "melee" ? 0 : 90,
          rof_single: role === "melee" ? 0 : 1,
          rof_semi: role === "melee" ? 0 : 3,
          rof_full: 0,
          magazineMax: role === "melee" ? 0 : 30,
          magazineCur: role === "melee" ? 0 : 30
        }
      },
      {
        name: "Нож / Пистолет запасной",
        type: "weapon",
        system: {
          equipped: true,
          weaponClass: role === "melee" ? "pistol" : "melee",
          damage: "1d10+2",
          penetration: 0,
          damageType: "impact",
          range: role === "melee" ? 30 : 0,
          rof_single: role === "melee" ? 1 : 0,
          rof_semi: 0,
          rof_full: 0,
          magazineMax: role === "melee" ? 12 : 0,
          magazineCur: role === "melee" ? 12 : 0
        }
      }
    ]
  };
  const actor = await globalThis.Actor.create(actorData);
  if (placeToken && actor && globalThis.canvas?.scene) {
    const view = globalThis.canvas.stage?.pivot || { x: 1000, y: 1000 };
    const gSize = globalThis.canvas.grid?.size || 100;
    const x = Math.max(0, Math.round((view.x - gSize / 2) / gSize) * gSize);
    const y = Math.max(0, Math.round((view.y - gSize / 2) / gSize) * gSize);
    const tokData = await actor.getTokenDocument({ x, y });
    await globalThis.canvas.scene.createEmbeddedDocuments("Token", [tokData.toObject()]);
  }
  return actor;
}

/** 12. Записи Палитры Игрока (Ctrl+K для не-ГМ — Zero-Leak). */
export function getPlayerPaletteEntries(actor) {
  if (!actor) return [];
  const entries = [];
  const items = [...(actor.items || [])];

  // Оружие
  for (const it of items.filter(i => i.type === "weapon")) {
    const eq = Boolean(it.system?.equipped);
    entries.push({
      id: `wpn:${it.id}`,
      group: "Оружие",
      icon: "fa-solid fa-crosshairs",
      title: it.name,
      sub: `${it.system?.damage || "—"} · Проб. ${it.system?.penetration ?? 0}${eq ? " · В руках" : ""}`,
      hint: "Enter: лист · Shift+Enter: быстрая атака",
      keywords: `${it.name} weapon оружие атака`,
      priority: eq ? 100 : 70,
      run: async ({ shiftKey = false } = {}) => {
        if (shiftKey) return executeQuickAttack(actor, it);
        return it.sheet?.render?.(true);
      }
    });
  }

  // Силы и молитвы
  const powerTypes = {
    psychicPower: ["Психосилы", "fa-solid fa-eye"],
    techPower: ["Техночудеса", "fa-solid fa-microchip"],
    navigatorPower: ["Силы Навигатора", "fa-solid fa-compass"],
    faithPower: ["Молитвы и Чудеса", "fa-solid fa-sun"],
    ability: ["Способности", "fa-solid fa-bolt"]
  };
  for (const it of items) {
    const meta = powerTypes[it.type];
    if (!meta) continue;
    entries.push({
      id: `pwr:${it.id}`,
      group: meta[0],
      icon: meta[1],
      title: it.name,
      sub: it.system?.discipline || it.system?.action || meta[0],
      keywords: `${it.name} ${meta[0]} ${it.system?.discipline || ""}`,
      priority: 85,
      run: () => it.sheet?.render?.(true)
    });
  }

  // Расходники (препараты)
  for (const it of items.filter(i => i.type === "drug")) {
    entries.push({
      id: `drg:${it.id}`,
      group: "Препараты",
      icon: "fa-solid fa-syringe",
      title: it.name,
      sub: `Доз: ${it.system?.quantity ?? it.system?.qty ?? 1}`,
      keywords: `${it.name} препарат стимулятор drug`,
      priority: 65,
      run: () => it.sheet?.render?.(true)
    });
  }

  // Навыки и характеристики
  for (const sk of getSkillsList(actor)) {
    entries.push({
      id: `sk:${sk.key}`,
      group: sk.group,
      icon: sk.key === "dodge" || sk.key === "parry" ? "fa-solid fa-shield-halved" : "fa-solid fa-dice-d20",
      title: sk.label,
      sub: sk.threshold != null ? `Порог ${sk.threshold}` : "",
      keywords: `${sk.label} ${sk.key} тест бросок`,
      priority: ["awareness", "dodge", "parry", "stealth"].includes(sk.key) ? 90 : 50,
      run: ({ shiftKey = false } = {}) => rollSkillCheck(actor, sk.key, { mode: shiftKey ? "adv" : "normal" })
    });
  }

  return entries;
}

/** 13. Сворачиваемый мини-статблок для строки бойца в Трекере боя (только ГМ). */
export function getCombatantMiniStatblock(actor) {
  if (!actor) return null;
  const s = actor.system || {};
  if (actor.type === "vehicle") {
    return {
      kind: "vehicle",
      armorLine: `Броня Ф/Б/Т: ${s.armour?.front ?? 0} / ${s.armour?.side ?? 0} / ${s.armour?.rear ?? 0}`,
      vitalsLine: `Структура: ${s.structure?.value ?? 0}/${s.structure?.max ?? 0} · Крит: ${s.structure?.critical ?? 0}`,
      weapons: [...(actor.items || [])].filter(i => i.type === "vehicleWeapon" || i.type === "weapon").slice(0, 5)
        .map(w => ({ id: w.id, name: w.name, dmg: w.system?.damage || "—", pen: w.system?.penetration ?? 0 })),
      statuses: WH_STATUSES.slice(0, 8).map(st => ({ id: st.id, name: st.name, active: actor.effects?.some?.(e => e.statuses?.has?.(st.id)) }))
    };
  }
  if (actor.type === "horde") {
    return {
      kind: "horde",
      armorLine: `Поглощение: ${s.absorption ?? 0} · Размер: ${signedMod(s.sizeMod ?? 0)}`,
      vitalsLine: `Магнитуда: ${s.magnitude?.value ?? 0}/${s.magnitude?.start ?? 0}`,
      weapons: [...(actor.items || [])].filter(i => i.type === "weapon").slice(0, 5)
        .map(w => ({ id: w.id, name: w.name, dmg: w.system?.damage || "—", pen: w.system?.penetration ?? 0 })),
      statuses: []
    };
  }
  const ap = s.armor || {};
  const tb = Number(s.characteristics?.t?.bonus) || 0;
  const dodge = computeSkillInfo(actor, "dodge").threshold;
  const parry = computeSkillInfo(actor, "parry").threshold;
  const quickStatusIds = ["stunned", "prone", "bleeding", "burning", "pinned", "blinded", "frenzied", "dead"];
  const cond = s.conditions || {};
  return {
    kind: actor.type,
    armorLine: `Броня Г/Т/Р/Н: ${ap.head ?? 0}/${ap.body ?? 0}/${ap.rightArm ?? 0}/${ap.rightLeg ?? 0} · СБ ${tb}`,
    vitalsLine: `Укл ${dodge} · Пар ${parry} · Уст ${s.fatigue?.value ?? 0}/${s.fatigue?.max ?? 0}`,
    weapons: [...(actor.items || [])].filter(i => i.type === "weapon").slice(0, 6)
      .map(w => ({ id: w.id, name: w.name, dmg: w.system?.damage || "—", pen: w.system?.penetration ?? 0 })),
    statuses: quickStatusIds.map(id => {
      const st = STATUS_BY_ID.get(id);
      const active = Boolean((st?.key && cond[st.key]) || actor.effects?.some?.(e => e.statuses?.has?.(id)));
      return { id, name: st?.name || id, active };
    })
  };
}

/** 14. Перенос отряда на другую сцену через нативный Нексус Сцен (execSceneTeleport). */
export async function transferPartyToScene(sceneId, { activate = true } = {}) {
  if (!globalThis.game?.user?.isGM) return false;
  const toScene = globalThis.game.scenes?.get?.(sceneId);
  if (!toScene) return false;
  const fromScene = globalThis.canvas?.scene || globalThis.game.scenes?.active || null;
  const party = getPartyActors();
  const partyIds = new Set(party.map(a => a.id));

  if (fromScene && fromScene.id !== toScene.id) {
    const tokenIds = [...(fromScene.tokens || [])]
      .filter(t => t.actorId && partyIds.has(t.actorId))
      .map(t => t.id);
    if (tokenIds.length) {
      if (!await execSceneTeleport({ fromSceneId: fromScene.id, toSceneId: toScene.id, tokenIds }, globalThis.game.user)) return false;
    }
  }
  if (activate) await toScene.activate();
  return true;
}
