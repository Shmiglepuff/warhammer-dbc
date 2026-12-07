// module/combat/initiative.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Инициатива DoomBC (стр. 32, таланты стр. 60-110) — считается сама.
//   1d10 + лучший из бонусов: A.b; I.b (Combat Formation); P.b (Combat Sense)
//   + модификаторы (Paranoia +2, Combat Formation +1, трейты, поле листа)
//   + Fastest Hand: только ножи/пистолеты — +WS.b / +BS.b;
//   Lightning Reflexes — 2d10, берётся больший; ничья — выше A (дробная часть).
//   Орда — A.b существ; техника — Инициатива водителя (командира, стрелка).
//  Автоброс: кто попал в бой — сразу бросает (NPC без игроков — скрытно для ГМа),
//  на старте боя добрасываются пропущенные. Отключается настройкой мира.
// ─────────────────────────────────────────────────────────────────────────────
import { ownedTalents } from "../constants/talent-mechanics.mjs";
import { hasElite } from "../helpers/elites.mjs";
import { getAstartesHouseruleMods } from "../helpers/houserules.mjs";

const SYS = "warhammer-dbc";
const SETTING = "autoInitiative";
const isKnife = (w) => /(^|;)\s*Нож/.test(String(w.system?.special || "")) || /Нож|Кинжал|Knife|Dagger/i.test(w.name);
const isPistol = (w) => w.system?.weaponClass === "pistol";

/** Кто «ведёт» технику в бою (пилот → мехвод → командир → стрелок). */
function vehicleOperator(actor) {
  const crew = Array.isArray(actor.system?.stations) ? actor.system.stations : [];
  const seat = ["pilot", "driver", "commander", "gunner"].map(r => crew.find(s => s.role === r && s.uuid)).find(Boolean);
  if (!seat) return null;
  let op = null;
  try { op = fromUuidSync(seat.uuid); } catch (e) { op = null; }
  op = op?.actor ?? op;
  return op && op !== actor ? op : null;
}

/** Состав броска Инициативы: { dice, bonus, tie, parts[] } (null — по ядру). */
export function initiativePlan(actor) {
  if (!actor) return null;
  if (actor.type === "starSystem") return null;
  // Пустотный корабль (Книга Пустоты v.2): 1d10 + бонус Обнаружения (DT).
  if (actor.type === "ship") {
    const dt = Number(actor.system?.derived?.dt ?? actor.system?.detection) || 0;
    const dtBonus = Math.floor(Math.max(0, dt) / 10);
    return { dice: "1d10", bonus: dtBonus, tie: Math.max(0, dt) / 100, parts: [`DT ${dt} (бонус +${dtBonus})`] };
  }
  if (actor.type === "vehicle") {
    const op = vehicleOperator(actor);
    if (!op) {
      const der = actor.system?.derived || {};
      if (der.autonomous && der.autonomousBS > 0) {
        const ab = Math.floor(der.autonomousBS / 10);
        return { dice: "1d10", bonus: ab, tie: der.autonomousBS / 100, parts: [`Автопилот (BS ${der.autonomousBS} → +${ab})`] };
      }
      return { dice: "1d10", bonus: 0, tie: 0, parts: ["без экипажа — только 1d10"] };
    }
    const p = initiativePlan(op);
    return p ? { ...p, parts: [`по ${op.name}`, ...p.parts] } : null;
  }
  const ch = actor.system?.characteristics || {};
  const b = (k) => Number(ch[k]?.bonus) || 0;
  const tie = (Number(ch.ag?.total) || 0) / 100;
  if (actor.type === "horde") return { dice: "1d10", bonus: b("ag"), tie, parts: [`A.b ${b("ag")}`] };

  const tal = ownedTalents(actor);
  const has = (en) => tal.has(en);
  // Лучший бонус характеристики.
  let best = { k: "A", v: b("ag") };
  if (has("Combat Formation") && b("int") > best.v) best = { k: "I", v: b("int"), why: "Combat Formation" };
  if (has("Combat Sense") && b("per") > best.v) best = { k: "P", v: b("per"), why: "Combat Sense" };
  const parts = [`${best.k}.b ${best.v}${best.why ? ` (${best.why})` : ""}`];
  // Талант/трейт-модификаторы (Paranoia, Combat Formation…) и особенности силовой брони уже собраны листом (без двойного счёта).
  const tmod = Number(actor.system?.talentInitMod) || 0;
  const paInit = Number(actor.system?.powerArmour?.initMod) || 0;
  const pureTmod = tmod - paInit;
  if (pureTmod) parts.push(`таланты ${pureTmod >= 0 ? "+" : ""}${pureTmod}`);
  if (paInit) parts.push(`силовая броня ${paInit >= 0 ? "+" : ""}${paInit}`);
  const fieldMod = Number(actor.system?.initiativeMod) || 0;
  if (fieldMod) parts.push(`модиф. ${fieldMod >= 0 ? "+" : ""}${fieldMod}`);
  // Fastest Hand: только ножи и/или пистолеты в руках.
  let fast = 0;
  if (has("Fastest Hand")) {
    const eq = actor.items.filter(i => i.type === "weapon" && i.system?.equipped);
    if (eq.length && eq.every(w => isKnife(w) || isPistol(w))) {
      fast = Math.max(eq.some(isKnife) ? b("ws") : 0, eq.some(isPistol) ? b("bs") : 0);
      if (fast) parts.push(`Fastest Hand +${fast}`);
    }
  }
  const lr = has("Lightning Reflexes");
  if (lr) parts.unshift("Lightning Reflexes: 2d10, больший");
  // Liber Noctis: Повелитель Когтя — +2 к Инициативе при названной Добыче.
  const claw = actor.getFlag?.(SYS, "nlClaw");
  const clawInit = (hasElite(actor, "Повелитель Когтя") && claw?.prey) ? 2 : 0;
  if (clawInit) parts.push(`Повелитель Когтя (Добыча) +${clawInit}`);
  // Хоумрул Астартес: +4 к Инициативе.
  const hrInit = getAstartesHouseruleMods(actor).init || 0;
  if (hrInit) parts.push(`Астартес (хоумрул) +${hrInit}`);
  return { dice: lr ? "2d10kh" : "1d10", bonus: best.v + tmod + fieldMod + fast + clawInit + hrInit, tie, parts };
}

/** Участник боя с инициативой по правилам системы. */
const BaseCombatant = globalThis.Combatant ?? class {};
export class WhCombatant extends BaseCombatant {
  getInitiativeRoll(formula) {
    if (formula) return super.getInitiativeRoll(formula);
    const plan = initiativePlan(this.actor);
    if (!plan) return super.getInitiativeRoll(formula);
    const f = `${plan.dice} + ${plan.bonus} + ${plan.tie.toFixed(2)}`;
    return Roll.create(f, this.actor?.getRollData?.() ?? {});
  }
}

/** Бросить Инициативу участникам: игровым — открыто, NPC — для ГМа. */
export async function autoRollInitiative(combat, ids) {
  const need = ids.map(id => combat.combatants.get(id)).filter(c => c && c.initiative == null && c.actor);
  if (!need.length) return;
  const pcs = need.filter(c => c.hasPlayerOwner).map(c => c.id);
  const npcs = need.filter(c => !c.hasPlayerOwner).map(c => c.id);
  if (pcs.length) await combat.rollInitiative(pcs);
  if (npcs.length) {
    const isV14 = (globalThis.game?.release?.generation ?? 14) >= 14;
    await combat.rollInitiative(npcs, isV14 ? { messageMode: "gm" } : { messageOptions: { rollMode: "gmroll" } });
  }
}

export function registerInitiative() {
  CONFIG.Combatant.documentClass = WhCombatant;
  game.settings.register(SYS, SETTING, {
    name: "Автоброс Инициативы",
    hint: "Участник, добавленный в бой, сразу бросает Инициативу по правилам (A.b / I.b / P.b, Lightning Reflexes, Paranoia, Fastest Hand; техника — по водителю). NPC без игроков — скрытым броском для ГМа.",
    scope: "world", config: true, type: Boolean, default: true
  });

  // Добавили в бой — бросить (пачкой: токены обычно добавляют группой).
  const pending = new Map();
  Hooks.on("createCombatant", (cb) => {
    if (game.users.activeGM?.id !== game.user.id || !game.settings.get(SYS, SETTING)) return;
    const combat = cb.parent; if (!combat) return;
    const set = pending.get(combat.id) || { ids: new Set(), t: null };
    set.ids.add(cb.id); clearTimeout(set.t);
    set.t = setTimeout(() => { pending.delete(combat.id); autoRollInitiative(combat, [...set.ids]); }, 250);
    pending.set(combat.id, set);
  });
  // Старт боя — добросить тех, кто остался без Инициативы.
  Hooks.on("combatStart", (combat) => {
    if (game.users.activeGM?.id !== game.user.id || !game.settings.get(SYS, SETTING)) return;
    autoRollInitiative(combat, combat.combatants.map(c => c.id));
  });

  // Карточка броска: из чего сложилась Инициатива.
  Hooks.on("preCreateChatMessage", (msg) => {
    if (!msg.getFlag("core", "initiativeRoll")) return;
    const sp = msg.speaker || {};
    const actor = (sp.scene && sp.token && game.scenes.get(sp.scene)?.tokens.get(sp.token)?.actor) || game.actors.get(sp.actor);
    const plan = initiativePlan(actor);
    if (!plan) return;
    msg.updateSource({ flavor: `${msg.flavor || ""}<div class="wh-init-parts">${plan.parts.join(" · ")}${plan.tie ? ` · ничья — по A (${Math.round(plan.tie * 100)})` : ""}</div>` });
  });
}
