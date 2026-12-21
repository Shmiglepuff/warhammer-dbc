// module/weapons/boot.mjs
// Регистрация провайдеров автоматизации оружия и производных характеристик от талантов/оружия.

import {
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS,
  PSY_FX_PROVIDERS,
  ownedTalents
} from "../constants/talent-mechanics.mjs";
import { registerDerivedActorProvider } from "../data/derived/character.mjs";
import { aeldariWeaponAttackCtx, aeldariWeaponRollFx, aeldariWeaponTestMods, aeldariWeaponPsyFx } from "./aeldari-drukhari.mjs";
import { coreWeaponAttackCtx, coreWeaponRollFx, coreWeaponTestMods } from "./core-factions.mjs";

let _registered = false;

const CHAR_SPEC_MAP = {
  ws: "ws", bs: "bs", s: "s", t: "t", a: "ag", ag: "ag",
  i: "int", int: "int", p: "per", per: "per", w: "wp", wp: "wp",
  f: "fel", fel: "fel", inf: "inf",
  "бб": "ws", "нс": "bs", "сил": "s", "вын": "t", "лов": "ag",
  "инт": "int", "вос": "per", "вол": "wp", "общ": "fel", "вл": "inf"
};

function _addUnnatural(chars, key, delta) {
  const c = chars?.[key];
  if (!c || !(delta > 0)) return;
  c.bonus = (Number(c.bonus) || 0) + delta;
}

function _floorUnnatural(chars, key, floorVal) {
  const c = chars?.[key];
  if (!c || !(floorVal > 0)) return;
  const base = Math.floor((Number(c.total) || 0) / 10);
  const curUnnat = Math.max(0, (Number(c.bonus) || 0) - base);
  if (floorVal > curUnnat) {
    c.bonus = base + floorVal;
  }
}

/** Провайдер производных данных персонажа: пассивы талантов (Аэльдари/Друкхари/Экзодиты/Ядро) и экипированного оружия. */
export function applyWeaponAndTalentDerived(actor, system) {
  if (!actor || !system || actor.type !== "character") return;
  const chars = system.characteristics || {};
  const owned = ownedTalents(actor);
  const equippedWeapons = (actor.items || []).filter(i => i.type === "weapon" && i.system?.equipped);

  // ── 1. Таланты, влияющие на Сверхъестественные характеристики, Раны, Реакции, Судьбу, Когницию ──
  // Beyond Human / За Гранью Человека: +1 Unnatural выбранной характеристике (по специализации)
  const bh = owned.get("Beyond Human");
  if (bh) {
    for (const sp of (bh.specs || [])) {
      const tok = String(sp || "").trim().toLowerCase().replace(/\./g, "");
      const ck = CHAR_SPEC_MAP[tok] || Object.entries(CHAR_SPEC_MAP).find(([k]) => tok.startsWith(k))?.[1];
      if (ck) _addUnnatural(chars, ck, bh.specCounts?.[tok] || 1);
    }
  }

  // Klaivex / Клэйвекс: Unnatural WS → минимум +6 с Клэйвом, +8 с Полуклэйвом
  if (owned.has("Klaivex")) {
    const hasDemi = equippedWeapons.some(w => /Полуклэйв|Полуклейв|Demiklaive/i.test(w.name || ""));
    const hasKlaive = equippedWeapons.some(w => /^(?:Клэйв|Клейв|Klaive)(?=$|[\s/(«"–-])/i.test(w.name || "") && !/Полуклэйв|Полуклейв|Demiklaive/i.test(w.name || ""));
    if (hasDemi) _floorUnnatural(chars, "ws", 8);
    else if (hasKlaive) _floorUnnatural(chars, "ws", 6);
  }

  // Lost Farseer / Заблудившийся Провидец: Unnatural P (+2), Unnatural W (+2)
  if (owned.has("Lost Farseer")) {
    _addUnnatural(chars, "per", 2);
    _addUnnatural(chars, "wp", 2);
  }

  // Eternal Guardian / Вечный Страж (Экзодиты): Unnatural WS (+2) и +1 Очко Судьбы
  if (owned.has("Eternal Guardian")) {
    _addUnnatural(chars, "ws", 2);
    if (system.fate && system.race !== "drukhari") {
      system.fate.max = (Number(system.fate.max) || 0) + 1;
    }
  }

  // Ishar / Ишар (Избранный Иши): Unnatural I → минимум +6, +I.b к максимуму Ран
  if (owned.has("Ishar")) {
    _floorUnnatural(chars, "int", 6);
    const ib = Math.max(0, Number(chars.int?.bonus) || 0);
    if (system.wounds && ib > 0) {
      system.wounds.max = (Number(system.wounds.max) || 0) + ib;
    }
  }

  // Exarch of the Ebon Talons / Экзарх Чёрных Когтей: Regeneration (T.b)
  if (owned.has("Exarch of the Ebon Talons")) {
    const tb = Math.max(1, Number(chars.t?.bonus) || 1);
    system.implantRegen = Math.max(Number(system.implantRegen) || 0, tb);
  }

  // Exarch of the Blinding Claw / Экзарх Ослепляющих Когтей: AP работает против Warp-Weapon
  if (owned.has("Exarch of the Blinding Claw") && system.absorption) {
    system.absorption.apVsWarpWeapon = true;
  }

  // Virtual Memory / Виртуальная Память (Техномистик): +2 макс. Когниции за взятие (до 3×) в Ноосфере
  const vm = owned.get("Virtual Memory");
  if (vm && system.cognition && system.noosphere?.connected) {
    const add = Math.min(3, vm.ranks || 1) * 2;
    system.cognition.max = (Number(system.cognition.max) || 0) + add;
  }

  // Power Cache / Силовой Заряд (Техномистик): +⌈I.b/2⌉ макс. заряда Катушки Потенции
  if (owned.has("Power Cache") && system.energy) {
    const add = Math.ceil((Number(chars.int?.bonus) || 0) / 2);
    if (add > 0) system.energy.maxTotal = (Number(system.energy.maxTotal) || 0) + add;
  }

  // ── 2. Экипированное уникальное оружие, меняющее характеристики ────────────
  // Меч-Сказитель / Роза Цегораха (Арлекины): Unnatural A (+4)
  if (equippedWeapons.some(w => /Меч-Сказитель|Роза Цегораха/i.test(w.name || ""))) {
    _addUnnatural(chars, "ag", 4);
  }

  // Длинная Винтовка Ульданоретхи (Рейнджеры): +5 к I
  if (equippedWeapons.some(w => /Ульданоретхи|Улданоретхи/i.test(w.name || ""))) {
    if (chars.int) {
      const next = Math.min(100, (Number(chars.int.total) || 0) + 5);
      const oldBase = Math.floor((Number(chars.int.total) || 0) / 10);
      const newBase = Math.floor(next / 10);
      chars.int.total = next;
      chars.int.bonus = (Number(chars.int.bonus) || 0) + (newBase - oldBase);
    }
  }
}

/** Регистрирует все провайдеры автоматизации оружия и расширенных талантов (идемпотентно). */
export function registerWeaponAndTalentMechanics() {
  if (_registered) return;
  _registered = true;

  ATTACK_CTX_PROVIDERS.push(aeldariWeaponAttackCtx);
  ATTACK_CTX_PROVIDERS.push(coreWeaponAttackCtx);
  ROLL_FX_PROVIDERS.push(aeldariWeaponRollFx);
  ROLL_FX_PROVIDERS.push(coreWeaponRollFx);
  TEST_MOD_PROVIDERS.push(aeldariWeaponTestMods);
  TEST_MOD_PROVIDERS.push(coreWeaponTestMods);
  PSY_FX_PROVIDERS.push(aeldariWeaponPsyFx);
  registerDerivedActorProvider("weapon-and-talent-derived", applyWeaponAndTalentDerived);
}
