import { loyalRule, loyalRules, verdictFor } from "./loyal-rules.mjs";

const _LOYAL_TRAIT_CACHE = new Map();
const _LOYAL_TALENT_CACHE = new Map();
const _LOYAL_ABILITY_CACHE = new Map();
const _LOYAL_CACHE_MAX = 2048;

function _loyalRuleFast(item) {
  if (!item) return null;
  const t = item.type;
  let cache;
  if (t === "trait") cache = _LOYAL_TRAIT_CACHE;
  else if (t === "talent") cache = _LOYAL_TALENT_CACHE;
  else if (t === "ability") cache = _LOYAL_ABILITY_CACHE;
  else return null;
  const rawName = item.name;
  if (typeof rawName === "string") {
    const hit = cache.get(rawName);
    if (hit !== undefined) return hit;
    const def = loyalRule(item) || null;
    if (cache.size >= _LOYAL_CACHE_MAX) cache.clear();
    cache.set(rawName, def);
    return def;
  }
  return loyalRule(item) || null;
}

function _actorItemsList(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  return raw;
}

function _ownedLoyalRulesFast(actor) {
  const rules = new Map();
  const list = _actorItemsList(actor);
  if (Array.isArray(list)) {
    for (let i = 0; i < list.length; i++) {
      const def = _loyalRuleFast(list[i]);
      if (def) rules.set(def.id, def);
    }
  } else {
    for (const item of list) {
      const def = _loyalRuleFast(item);
      if (def) rules.set(def.id, def);
    }
  }
  return rules;
}

function _hasLoyalRuleFast(actor, id) {
  const list = _actorItemsList(actor);
  if (Array.isArray(list)) {
    for (let i = 0; i < list.length; i++) {
      const def = _loyalRuleFast(list[i]);
      if (def && def.id === id) return true;
    }
  } else {
    for (const item of list) {
      const def = _loyalRuleFast(item);
      if (def && def.id === id) return true;
    }
  }
  return false;
}

const RE_ALLARUS_ARMOR = /аллари|allarus/i;

export const tactics = actor => actor?.flags?.["warhammer-dbc"]?.loyalTactics ?? {};
export const painLevel = actor => Math.max(0, Math.min(5, Math.floor(Number(actor?.flags?.["warhammer-dbc"]?.loyalPain) || 0)));
const zones = ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"];
const num = v => Number(v) || 0;
const add = (obj, key, delta) => { if (delta) obj[key] = num(obj[key]) + delta; };
const bonus = (actor, key) => num(actor?.system?.characteristics?.[key]?.bonus);

// Длинная запись о расходе может описывать несколько взаимоисключающих
// вариантов. Не извлекаем из неё первый попавшийся бонус как заряд владельца.
const handledSpends = new Set([
  "Зарядить спецмагазин (−1)", "Переключить Стойку Ка’та",
  "Абордажная Дружина", "Сменить Доктринальную Пластину", "Круг Суда (Поединок)"
]);
export const loyalSpendHandled = spend => handledSpends.has(spend?.name);

// Границы считаются по очереди участников. При перестановке инициативы
// ищем границу заново по ID бойца. Вне боя эффект можно снять вручную.
export function expiredTactic(record, combat) {
  if (!record?.combat || !combat || record.combat !== combat.id) return false;
  const round = num(combat.round);
  if (round !== record.endRound) return round > record.endRound;
  if (!record.until) return false;
  const index = combat.turns?.findIndex(c => c.id === record.until) ?? -1;
  return index < 0 || num(combat.turn) >= index + Number(!!record.inclusive);
}

function activeRules(actor) {
  const tac = tactics(actor);
  let hasAny = false;
  for (const _ in tac) { hasAny = true; break; }
  if (!hasAny) return [];
  const effects = [];
  for (const [id, record] of Object.entries(tac)) {
    const combat = record?.combat && (globalThis.game?.combats?.get?.(record.combat) ?? globalThis.game?.combat);
    if (record?.combat && globalThis.game?.combats?.has && !globalThis.game.combats.has(record.combat)) continue;
    if (expiredTactic(record, combat)) continue;
    if (id === "stray" && record?.choice === "receive") {
      effects.push({ id, record, reactions: 1, label: "Закон Бродячей Стаи" });
      continue;
    }
    const rule = loyalRules.get(id);
    const action = rule?.actions?.[record?.choice];
    if (!action?.effect || action.duration === "instant") continue;
    const effect = { ...action.effect };
    if (effect.shareKata) {
      if (tactics(actor).kata?.choice === record.kata) continue;
      if (record.choice === "full") Object.assign(effect, loyalRules.get("kata").actions[record.kata]?.effect);
      else if (record.kata === "kaptaris") effect.tests = [{keys:["parry"],mod:10}];
      else if (record.kata === "rendax") effect.smallGiant = true;
      else if (record.kata === "dacatari") effect.smallHorde = true;
    }
    if (effect.surge && (!combat || (combat.round === record.round && combat.combatant?.id === record.sourceTurn))) {
      effect.chars = { ws: 10, bs: 10 };
      effect.reactions = 1;
    }
    effects.push({ id, ...effect, label: rule.label + " · " + action.label, record });
  }
  const dual = effects.find(e => e.id === "dual");
  const overload = effects.find(e => e.id === "hound");
  if (dual || overload) {
    const state = dual || overload;
    if (overload || dual?.beast) {
      state.speed = 2;
      state.bonus = { per: 2 };
    } else state.speed = -1;
    const turret = effects.find(e => e.turret);
    if (turret && (overload || dual?.machine)) turret.hits = [{ mod: 10, side: "ranged", when: "стрельба из спинной турели" }];
  }
  return effects;
}

function _ownedWithSleep(actor) {
  const owned = _ownedLoyalRulesFast(actor);
  if (owned.size && actor?.flags?.["warhammer-dbc"]?.loyalLedger?.sleep) {
    for (const id of ["hatred","stronghold","price","champion","verdict","quarry"]) owned.delete(id);
  }
  return owned;
}

function checks(actor) {
  const owned = _ownedWithSleep(actor);
  const active = activeRules(actor);
  const all = [...owned.values(), ...active].filter(r => !(r.id === "sentence" && active.some(a => a.judged) && r.record?.choice === "hunt"));
  return { owned, active, all };
}

export function applyLoyalCharacteristics(ctx) {
  const { actor, system, traitCharBonus, traitCharValueBonus } = ctx;
  const owned = _ownedWithSleep(actor);
  const active = activeRules(actor);
  if (!owned.size && !active.length) {
    system.talentInitMod = ctx.traitInitMod;
    system.traitSpeedMod = ctx.traitSpeedMod;
    return;
  }
  if (owned.has("secrecy")) add(traitCharBonus,"wp",2);
  if (active.some(e=>e.id==="sanctum")) add(ctx,"armorHaywireReduce",2);
  if (owned.has("redemption") && !ctx.buckets.equippedArmor.some(i => zones.some(k => num(i.system?.[k]) > 0))) {
    add(ctx, "traitSpeedMod", 1);
    // В Stage 4 Макс. Ран ещё базовый. Учитываем плоские прибавки,
    // не меняя базу и не пересчитывая условие от изменившегося T.b.
    const max = num(actor._source?.system?.wounds?.max ?? system.wounds?.max) + num(ctx.traitWoundsBonus) + num(ctx.armorWoundsBonus);
    if (max > 0 && num(system.wounds?.value) * 2 < max) {
      add(traitCharBonus, "s", 2);
      add(traitCharBonus, "t", 1);
    }
  }
  for (const effect of active) {
    for (const [key, val] of Object.entries(effect.chars || {})) add(traitCharValueBonus, key, val);
    for (const [key, val] of Object.entries(effect.bonus || {})) add(traitCharBonus, key, val);
    add(ctx, "traitSpeedMod", effect.speed);
    add(ctx, "traitInitMod", effect.init);
    add(ctx, "traitWoundsBonus", effect.wounds);
  }
  system.talentInitMod = ctx.traitInitMod;
  system.traitSpeedMod = ctx.traitSpeedMod;
}

export function applyLoyalDerived({ actor, system }) {
  const mv = system.movement;
  let initiativeBonus = 0;
  if (mv && _hasLoyalRuleFast(actor, "stride")) {
    const armor = actor.items.find(i=>i.type==="armor"&&i.system?.equipped&&RE_ALLARUS_ARMOR.test(i.name));
    const penalty = Math.min(num(armor?.system?.agPenalty), Math.max(0,-num(system.armorCharBonus?.ag)));
    if (penalty>0 && mv.halfMove>0) {
      const ag=num(system.characteristics?.ag?.total);
      const delta=Math.floor((ag+penalty)/10)-Math.floor(ag/10);
      const ratio=(mv.halfMove+delta)/mv.halfMove;
      for (const key of ["halfMove","move","charge","run","sprint"]) if (mv[key]) mv[key]*=ratio;
    }
    if(mv.charge>0)mv.charge+=2;
  }
  for (const e of activeRules(actor)) {
    if (e.id === "ritual" || e.immuneFear) system.immuneFear = true;
    if (e.stasis && system.conditions) system.conditions.stupor=true;
    if (e.freePin && system.conditions) system.conditions.pinned=false;
    if (e.awake && system.conditions) system.conditions.unconscious=false;
    if (e.superAP && system.absorption?.superAP) {
      for (const key of zones) add(system.absorption.superAP,key,e.superAP);
    }
    if (e.id === "dual") system.loyalty = e.record.loyalty;
    if (e.dominus || e.sharedInit) {
      initiativeBonus = Math.max(initiativeBonus, num(e.sharedInit ? e.record.shared : e.record.int) - bonus(actor, "ag"));
    }
    if (e.armor && system.absorption?.armorOnly) {
      for (const key of zones) {
        add(system.absorption.armorOnly, key, e.armor);
        add(system.absorption, key, e.armor);
      }
    }
    if (!mv) continue;
    if (e.charge && mv.charge > 0) mv.charge += e.charge;
    if (e.halfSpeed && mv.halfMove > 0) {
      const ratio = Math.ceil(mv.halfMove / 2) / mv.halfMove;
      for (const key of ["halfMove", "move", "charge", "run", "sprint"]) if (mv[key]) mv[key] *= ratio;
    }
    if (e.immobile || e.noRun || e.noCharge) mv.charge = 0;
    if (e.immobile || e.noRun) {
      mv.run = 0;
      if (mv.sprint) mv.sprint = 0;
    }
    if (e.immobile) mv.halfMove = mv.move = 0;
  }
  add(system, "initiative", initiativeBonus);
  add(system, "talentInitMod", initiativeBonus);
}

export function loyalPsyFx(actor, _power, fx) {
  for (const e of activeRules(actor)) {
    if (!e.pr && !e.phen && !e.psyMod) continue;
    add(fx,"testMod",e.psyMod);
    add(fx, "ePR", e.pr);
    add(fx, "phenMod", e.phen);
    if (e.phen) fx.loyalForcePhen = true;
    if (e.psyNext && !e.record.cast) {
      add(fx, "testMod", e.psyNext);
      fx.loyalPsyNext = true;
    }
    fx.notes.push(e.label + (e.phen ? " · обязательный Феномен +10" : ""));
  }
}

export function loyalReactions(actor) {
  const result = { base: 0, evadeOnly: 0, parryOnly: 0, dodgeOnly: 0, notes: [] };
  for (const effect of activeRules(actor)) {
    if (!effect.reactions) continue;
    result.base += effect.reactions;
    result.notes.push(effect.label + " · " + (effect.reactions > 0 ? "+" : "") + effect.reactions + " Реакция");
  }
  return result;
}

export function loyalTestMods(actor, { skillKey, charKey, spec } = {}) {
  const key = skillKey || charKey;
  if (!key) return [];
  const out = [];
  for (const rule of checks(actor).all) {
    if(rule.borrowWill && key==="wp"){
      const mod = num(rule.record.will)-num(actor.system.characteristics?.wp?.total);
      out.push({key:"loyal-shepherd-w",label:"W Исповедника · Страх или Подавление",mod,auto:false});
    }
    const tests = rule.all ? [{ keys: ["*"], mod: rule.all }] : rule.tests || [];
    for (const [i, t] of tests.entries()) {
      if (!(t.keys.includes(key) || t.keys.includes("*")) || (t.spec && !t.spec.test(normalizeSpec(spec)))) continue;
      out.push({
        key: "loyal-" + rule.id + "-" + i, label: [rule.label, t.when].filter(Boolean).join(" · "),
        talent: rule.label, mod: t.mod, adv: !!t.adv, deg: t.deg || 0, degX2: !!t.twice, auto: !t.when
      });
    }
  }
  return out;
}
const normalizeSpec = spec => String(spec || "").replace(/ё/gi, "е");

const shield = item => item?.system?.weaponType === "shield" || /щит|shield/i.test(item?.name);
const slab = item => /slab shield|brute shield|плит[аы]|щит (?:грубой силы|громилы)/i.test(item?.name);
const caster = item => /топор кастеляна|castellan axe|guardian spear|копь[её] стража/i.test(item?.name);
const exitus = item => /экзитус|exitus/i.test(item?.name);
const blade = item => /executioner greatblade|клинок палача|меч палача/i.test(item?.name);
const needle = item => /needler|dartcaster|дротиком[её]т|иглом[её]т|игольчат/i.test(item?.name);
const shotgun = item => /watch shotgun|deathwatch shotgun|дробовик (?:караула|вахты)/i.test(item?.name);
const watch = item => item?.system?.weaponClass !== "heavy" && (item?.system?.weaponType === "bolt" || shotgun(item));
function loadedWatchRound(actor,item) {
  const id = item?.system?.loadedAmmoId;
  const ammo = id && actor.items?.get?.(id);
  return ammo && /kraken|hellfire|dragonfire|vengeance|кракен|адское пламя|огонь дракона|возмезди/i.test(ammo.name);
}
const judgementSword = item => /ч[её]рный меч|black sword/i.test(item?.name)
  || (item?.system?.twoHanded && /силовой меч|power sword/i.test(item?.name));
const compatibleTurret = item => {
  const sys = item?.system || {};
  const rarity = String(sys.rarity ?? "").match(/^R?(\d+)$/i);
  return ["solid","sp","laser","las","stub"].includes(sys.weaponType)
    && (sys.weaponClass === "pistol" || sys.compact || sys.properties?.some?.(p=>p.key === "compact"))
    && (!rarity || Number(rarity[1]) <= 1);
};

// Окно атаки и сборка профиля используют одни и те же ограничения.
// При запросе профиля без выданного предмета флаг сам по себе ничего не даёт.
function choices(actor, weapon, melee, { owned, active }) {
  const rows = new Map();
  const offer = (key, label) => rows.set("loyal-" + key, label);
  const has = key => owned.has(key);
  if (has("signature")) offer("signature", "Именная выучка · оружие выбранного подтипа, +1 урон");
  if (has("velvet")) {
    offer("velvet", "Бархатный кинжал · +1 Pen");
    offer("bare", "Бархатный кинжал · открытая зона, +2 урон вместо Pen");
  }
  if (has("stronghold") || has("price")) offer("oath", "Цель Обета или её слуги" + (has("stronghold") ? " · +2 урон" : "") + (has("price") ? " · +1 успех" : ""));
  if (has("verdict")) offer("verdict", "Ступень 5 · сама Цель Обета, +2 Pen и Sanctified");
  if (melee && has("hatred")) offer("hatred", "Ступень 1 · уже была Ненависть, +1 урон");
  if (melee) {
    if(has("suppress")) offer("suppress","Гашение Бунта · щит или Shocking по Орде, +1 Магнитуда");
    if (has("circle") && judgementSword(weapon)) {
      const row = verdictFor(actor);
      if (row?.count && row.count === row.armor + row.critical + row.reroll) {
        offer("sentence", "Круг Суда · +" + (2*row.armor) + " Pen, +" + row.critical + " Крит, перебросов " + row.reroll);
      }
    }
    if (has("sigismund") && /ч[её]рный меч|black sword/i.test(weapon?.name)) offer("pure", "Чистый Удар · Extreme (8)");
    if (has("ram") && shield(weapon)) {
      offer("ram", "Удар щитом в свой ход · +1 Pen, Concussive (1)");
      offer("push", "Ответный отжим · +1 Pen");
    }
    if (has("stun") && shield(weapon)) offer("stun", "Разряд щита · Shocking, раз за ход");
    if (has("riot") && (shield(weapon) || /палиц|maul|baton/i.test(weapon?.name))) offer("riot", "Натиск в плотный строй · +S.b урон");
    if (has("slab") && slab(weapon)) {
      offer("crush", "Прижатие к преграде · +1d5 урон");
      if (/slab|плит/i.test(weapon.name)) offer("small", "Натиск плитой по Размеру 0–1 · Concussive (2)");
    }
    if (has("anathema") && blade(weapon)) offer("blade", "Охота Анафемы · +1 Proven, до 3");
    if (has("arrival")) offer("arrival", "Молния Золотой Зари · +2 Pen");
    if (has("tyrants")) offer("tyrants", "Убийцы тиранов · +1 Felling");
    if (has("allarus") && caster(weapon)) {
      offer("allarus", "Казнь Аллари · +1 Felling и Extreme (9)");
      offer("field", "Казнь Аллари · цель с полем, −15 к щиту вместо +1 к криту");
    }
  } else {
    if (has("ammo") && watch(weapon) && !loadedWatchRound(actor,weapon)) {
      offer("kraken", "Кракен · +3 Pen, дальность ×1,5");
      offer("hellfire", "Адское пламя · живая цель без гермоброни выше 8 AP, C, Toxic (3)");
      offer("dragon", "Огонь Дракона · Flame");
      offer("wall", "Огонь Дракона · стена или пол, Flame и Blast (2)");
      offer("vengeance", "Возмездие · +5 Pen, Unreliable");
    }
    if (has("dossier") && exitus(weapon)) offer("dossier", "Выверенный выстрел · −20 к Избеганию цели");
    if (has("exitus") && exitus(weapon)) offer("exitus", "Приговор Экзитуса · выверенный выстрел по локации, −1 к порогу Extreme");
  }
  for (const e of active) {
    if(e.smallGiant && melee) offer("smallGiant","Рендакс · Размер 2+, +1 Pen");
    if(e.smallHorde && melee) offer("smallHorde","Дактарай · +1 в Магнитуду");
    if(e.crossfire&&!melee){
      offer("crossfire","Перекрёстный огонь · повторный выстрел, +1 Pen");
      offer("crossfire2","Перекрёстный огонь · Machine или силовая броня, +2 Pen");
    }
    if (e.holes) offer("holes", "Маллеус · по локации с пробоиной, +" + (2 * e.holes) + " Pen");
    if (e.weakpoint) {
      const restriction = actor.uuid === e.record.source ? "" : " · Blast, Melta, Ordnance или заряд";
      offer("weakpoint", "По Точке Слома · +" + e.weakpoint + " Pen" + (e.structure ? ", Wrecker (+1)" : "") + restriction);
    }
    if (e.curse) offer("curse", "Метка · по Проклятому " + (e.curse === "proven" ? "Proven (3)" : "Toxic (1)"));
    if (e.trap) offer("trap", "Капкан · −15 к Избеганию цели");
    if (e.oathAlly) offer("ally", "Клич крестоносца · +1 урон по Цели Обета");
    if (e.judged) {
      offer("judge", "Обречённый Законом · +2 урон");
      offer("judgeAP", "Обречённый Законом · броня 6+, +1 Pen вместо урона");
    }
    if (e.aimed && !melee) offer("aim", "Прицелься! · первый одиночный выстрел или короткая очередь, +1 Pen");
    if (e.giant && melee) offer("rendax", "Рендакс · Размер 2+, техника или Сверхброня, +2 Pen и Felling");
    if (e.horde && melee) {
      offer("horde", "Дактарай · оружие Кустодиев, +2 в Магнитуду");
      offer("large", "Дактарай · одиночная цель Размера 2+, −2 Pen");
    }
  }
  return rows;
}

export function loyalAttackContext(actor, weapon, { isMelee = false } = {}, res) {
  const state = checks(actor);
  for (const rule of state.all) {
    if (rule.turret && !compatibleTurret(weapon)) continue;
    const hits = rule.all ? [{ mod: rule.all }, ...(rule.hits || [])] : rule.hits || [];
    for (const [i, h] of hits.entries()) {
      if (h.side && h.side !== (isMelee ? "melee" : "ranged")) continue;
      res.hit.push({
        key: "loyal-" + rule.id + "-" + i, label: [rule.label, h.when].filter(Boolean).join(" · "),
        mod: h.mod, auto: !h.when, rof: h.rof || null
      });
    }
  }
  if (state.owned.has("anathema") && ((isMelee && blade(weapon))
      || (!isMelee && /vratine|psyk.?out|вратин|псайк.?аут/i.test(weapon?.name)))) {
    res.hit.push({ key: "loyal-witch", label: isMelee ? "Анафема · Одержимый, без Hatred" : "Анафема · псайкер, демон или Одержимый", mod: 10, auto: false });
  }
  if (state.owned.has("needle") && !isMelee && needle(weapon)) {
    res.hit.push({ key: "loyal-needle", label: "Точная игла · с прицеливанием по открытой зоне или сочленению", mod: 10, auto: false });
  }
  for (const [key, label] of choices(actor, weapon, isMelee, state)) res.toggles.push({ key, label });
}

export function loyalAttack(actor, item, { isMelee, entries, fx, opts = {}, rofMode }) {
  const state = checks(actor);
  const has = key => state.owned.has(key);
  if (!state.owned.size && !state.active.length) return;
  const offered = choices(actor, item, isMelee, state);
  const enabled = id => offered.has("loyal-" + id) && opts.talentToggles?.includes?.("loyal-" + id);
  const note = msg => (fx.notes ??= []).push(msg);
  const prop = key => entries.find(p => p.key === key);
  function grant(key, rating) {
    const old = prop(key);
    if (!old) entries.push(rating ? { key, rating } : { key });
    else if (rating) old.rating = Math.max(rating, num(old.rating));
  }
  function extreme(n) {
    const old = prop("extreme");
    if (old) old.rating = Math.min(num(old.rating) || 10, n);
    else grant("extreme", n);
  }
  const impact = (dmg, pen, name) => {
    add(fx, "dmg", dmg);
    add(fx, "pen", pen);
    note(name);
  };
  const charge = rofMode === "charge";
  const allOut = ["allout", "fullatk"].includes(rofMode);
  if (isMelee) {
    if (has("sacresant") && /storm shield|boarding shield|штормовой щит|абордажный щит/i.test(item?.name)) grant("sanctified");
    if (enabled("smallGiant")) impact(0,1,"Рендакс · штрих");
    if (enabled("smallHorde")) grant("devastating",num(prop("devastating")?.rating)+1);
    if (enabled("suppress") && (shield(item)||prop("shocking"))) grant("devastating",num(prop("devastating")?.rating)+1);
    if (enabled("sentence")) {
      const row = verdictFor(actor);
      impact(0, 2 * row.armor, "Круг Суда · перебросов защиты " + row.reroll);
      add(fx,"critBonus",row.critical);
    }
    for (const e of state.active) {
      if (e.meleeDmg || e.meleePen) impact(e.meleeDmg, e.meleePen, e.label);
      if (charge && e.chargePen) impact(0, e.chargePen, e.label);
      if (charge && e.chargeShock) { grant("shocking"); note(e.label); }
    }
    if (has("pain") && painLevel(actor)) impact(painLevel(actor), 0, "Боль — Молитва · +" + painLevel(actor) + " урона");
    if (has("neuro") && /neuro.?gauntlet|нейро[ -]?перчатк/i.test(item?.name)) {
      impact(0, Math.max(0, Math.min(2, 5 - num(item.system?.penetration))), "Нейро-Разрыв");
    }
    if (enabled("pure") && rofMode === "melee") { extreme(8); note("Чистый Удар"); }
    if (has("rev") && (charge || allOut) && (/эвисцератор|eviscerator/i.test(item?.name)
        || (item?.system?.weaponType === "chain" && (item.system.twoHanded || opts.gripKey === "2р")))) {
      const index = entries.findIndex(p => p.key === "imprecise");
      if (index >= 0) { entries.splice(index, 1); note("Разгон Эвисцератора · без Imprecise"); }
    }
    if (has("slab") && slab(item) && (charge || allOut)) {
      grant("concussive", charge && enabled("small") ? 2 : 1);
      impact(0, Math.max(0, 2 - num(item.system?.penetration)), "Крушащий таран плитой");
      if (enabled("crush")) (fx.bonusFormulas ??= []).push("1d5");
    }
  }
  for (const e of state.active) {
    if (e.toxicBoost && prop("toxic")) grant("toxic",Math.min(5,num(prop("toxic").rating)+1));
    if (e.overfeed && !isMelee && /штурмболтер|штурмовой болтер|штурмовая пушка|тяж[её]лый огнем[её]т|циклон|storm bolter|assault cannon|heavy flamer|cyclone/i.test(item?.name)){
      add(fx,"reliability",-1);
      if (/cyclone|циклон/i.test(item.name))grant("blast",num(prop("blast")?.rating)+1);
      else if (/flamer|огнем[её]т/i.test(item.name)&&num(item.system?.range)>0) fx.loyalRangeMult=1+5/num(item.system.range);
      else { fx.loyalRof=1; note("Перегрузка · +1 RoF"); }
    }
    if (e.tainted && isMelee) { grant("tainted"); note(e.label + " · Tainted"); }
    if (e.bloodDmg) impact(2 * num(e.record.lost), 0, "Ритуал Кхорна");
    if (e.holes && enabled("holes")) impact(0, 2 * e.holes, "Пробоина · снизить природную броню на " + (2 * e.holes));
    if (e.weakpoint && enabled("weakpoint")) {
      impact(0, e.weakpoint, e.label);
      if (e.structure) grant("wrecker", num(prop("wrecker")?.rating) + 1);
    }
    if (e.curse && enabled("curse")) {
      grant(e.curse, e.curse === "proven" ? 3 : 1);
      note(e.label);
    }
  }
  // Типы боекомплекта взаимоисключающие. Не меняем исходное оружие или документ патронов.
  const rounds = ["kraken", "hellfire", "wall", "dragon", "vengeance"].filter(enabled);
  if (rounds.length > 1) note("Выбрано несколько патронов Вахты · учтён только первый");
  switch (rounds[0]) {
    case "kraken": {
      fx.loyalRangeMult = 1.5;
      if (shotgun(item)) {
        const scatter = entries.findIndex(p => p.key === "scatter");
        if (scatter >= 0) entries.splice(scatter, 1);
        grant("accurate");
      }
      impact(0, 3, "Кракен");
      break;
    }
    case "hellfire":
      fx.loyalDamageType = "chemical";
      grant("toxic", 3);
      if (rofMode === "single") (fx.bonusFormulas ??= []).push("1d5");
      note("Адское пламя · Toxic (3), игнорирует Natural Armour");
      break;
    case "wall":
    case "dragon":
      grant("flame");
      if (rounds[0] === "wall") grant("blast", 2);
      note("Огонь Дракона · не учитывать до 6 AP укрытия");
      break;
    case "vengeance":
      grant("unreliable");
      impact(0, 5, "Возмездие · при 91+ перегрев");
      break;
  }
  if (enabled("ram") || enabled("push")) {
    if (enabled("ram")) grant("concussive", 1);
    impact(0, 1, "Таранный удар щитом");
  }
  if (enabled("stun")) { grant("shocking"); note("Разряд щита · Shocking"); }
  if (enabled("riot") && charge) impact(bonus(actor, "s"), 0, "Таран подавления");
  if (enabled("signature")) impact(1, 0, "Именная выучка");
  if(enabled("crossfire") || enabled("crossfire2")) impact(0,enabled("crossfire2")?2:1,"Перекрёстный огонь");
  if (enabled("velvet") || enabled("bare")) impact(enabled("bare") ? 2 : 0, enabled("bare") ? 0 : 1, "Бархатный кинжал");
  if (enabled("blade")) { grant("proven", Math.min(3, num(prop("proven")?.rating) + 1)); note("Охота Анафемы · Proven"); }
  if (enabled("dossier")) { add(fx, "targetEvadeMod", -20); note("Выверенный выстрел · −20 к Избеганию"); }
  if (enabled("exitus")) { extreme(Math.max(2, (num(prop("extreme")?.rating) || 10) - 1)); note("Приговор Экзитуса"); }
  if (enabled("trap")) { add(fx, "targetEvadeMod", -15); note("Капкан · −15 к Избеганию"); }
  if (enabled("judge") || enabled("judgeAP")) impact(enabled("judgeAP") ? 0 : 2, enabled("judgeAP") ? 1 : 0, "Приговор на месте");
  if (enabled("aim") && ["single", "semi"].includes(rofMode)) impact(0, 1, "Прицелься!");
  if (enabled("rendax")) {
    const rating = num(prop("felling")?.rating);
    grant("felling", rating > 0 ? rating + 1 : 2);
    impact(0, 2, "Рендакс");
  }
  if (enabled("horde")) { grant("devastating", num(prop("devastating")?.rating) + 2); note("Дактарай · +2 в Магнитуду"); }
  else if (enabled("large")) impact(0, -Math.min(2, num(item?.system?.penetration)), "Дактарай · крупная цель");
  if (enabled("arrival")) impact(0, 2, "Молния Золотой Зари");
  if (enabled("tyrants")) { grant("felling", num(prop("felling")?.rating) + 1); note("Убийцы тиранов"); }
  if (enabled("allarus") && (charge || ["single", "standard", "normal", "melee"].includes(rofMode))) {
    const cap = /axe|топор/i.test(item.name) ? 4 : Infinity;
    grant("felling", Math.min(cap, num(prop("felling")?.rating) + 1));
    extreme(9);
    if (enabled("field")) add(fx, "shieldRatingPenalty", 15);
    else add(fx, "critBonus", 1);
    note("Казнь Аллари");
  }
  if (enabled("ally")) impact(1, 0, "Кровь Чемпиона");
  if (enabled("hatred")) impact(1, 0, "Первая Кровь");
  if (enabled("oath") || enabled("verdict")) {
    if (has("price")) add(fx, "deg", 1);
    if (enabled("verdict")) grant("sanctified");
    impact(has("stronghold") ? 2 : 0, enabled("verdict") ? 2 : 0, "Ступени Обета");
  }
}
