// module/combat/statuses.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Состояния листа ↔ значки токена (DoomBC, стр. 42-43).
//   • Набор статусов Foundry заменён состояниями системы (system.conditions):
//     значки в HUD токена, в трекере боя и на самом токене — одно и то же.
//   • Синхронизация в обе стороны: правка листа (или автоматика боя) вешает /
//     снимает значок; щелчок по значку в HUD токена меняет поле листа.
//   • Орда с Магнитудой 0 и техника, разваленная в ноль, — «Мертвы»
//     (Foundry отмечает такого участника боя побеждённым).
//  Значки вешает ровно один клиент — активный ГМ, иначе плодились бы дубли.
// ─────────────────────────────────────────────────────────────────────────────

const SYS = "warhammer-dbc";
/** Значки состояний — game-icons.net (CC BY 3.0), белые на прозрачном. */
const GI = (n) => `systems/warhammer-dbc/assets/icons/gi/${n}.svg`;

/** key — поле в system.conditions; hint — что состояние делает в бою. */
export const WH_STATUSES = [
  { id: "stunned", key: "stunned", name: "Оглушён", img: GI("knocked-out-stars"), rounds: "stunnedRounds",
    hint: "Пропускает Ход, не может Избегать; атаки по нему +20. Счётчик раундов снимает его сам." },
  { id: "prone", key: "prone", name: "Лежит", img: GI("falling"),
    hint: "Рукопашные атаки по нему +20, стрельба по нему −20 (дальше 3 м); сам в рукопашной −20. Встать — Полудействие." },
  { id: "unconscious", key: "unconscious", name: "Без сознания", img: GI("knockout"),
    hint: "Беспомощен: рукопашные атаки и выстрелы в упор попадают сами и наносят ×2 урона." },
  { id: "helpless", key: "helpless", name: "Беспомощен", img: GI("crossed-chains"),
    hint: "Рукопашные атаки и выстрелы в упор попадают автоматически и наносят ×2 урона до Поглощения." },
  { id: "stupor", key: "stupor", name: "Ступор", img: GI("sleepy"),
    hint: "Ошеломлён/недееспособен: не может совершать действия и реакции до выхода из ступора." },
  { id: "bleeding", key: "bleeding", name: "Кровотечение", img: GI("bleeding-wound"),
    hint: "В конце Хода d10 (−1 за уровень Обескровливания): 0 и ниже — смерть, 1–5 — +1 Обескровливание." },
  { id: "haemorrhaging", key: "haemorrhaging", name: "Обескровливание", img: GI("bleeding-heart"), level: "haemorrhagingLevel",
    hint: "−5 к тестам T за уровень; порог смерти: 5 уровней (Астартес — 10)." },
  { id: "burning", key: "burning", name: "Горит", img: GI("fire"),
    hint: "В начале Хода W+0 или паника; в конце — 1d10 E(Fl) без брони и Усталость. Потушить: A−20, полудействие (падает на землю)." },
  { id: "blinded", key: "blinded", name: "Ослеплён", img: GI("blindfold"), rounds: "blindedRounds",
    hint: "Тесты, зависящие от зрения, проваливаются; WS/BS −30." },
  { id: "deafened", key: "deafened", name: "Оглох", img: GI("mute"),
    hint: "Тесты на слух проваливаются автоматически; общение затруднено." },
  { id: "pinned", key: "pinned", name: "Подавлен", img: GI("bullet-impacts"),
    hint: "Только Полудействия, должен искать укрытие; в конце Хода тест W+0, успех снимает." },
  { id: "fatigued", key: "fatigued", name: "Усталость", img: GI("tired-eye"),
    hint: "−10 ко всем тестам (кроме T, Inf, Cor). На пороге T.b + W.b — потеря сознания." },
  { id: "poisoned", key: "poisoned", name: "Отравлен", img: GI("poison-bottle"),
    hint: "Эффект токсина — по описанию яда." },
  { id: "radiation", key: "radiation", name: "Облучён", img: GI("radioactive"), level: "radiationLevel",
    hint: "Лучевая болезнь — по уровню облучения." },
  { id: "hallucinogenic", key: "hallucinogenic", name: "Галлюцинации", img: GI("divided-spiral"),
    hint: "Галлюциноген: эффект по таблице." },
  { id: "crippling", key: "crippling", name: "Искалечен", img: GI("broken-bone"),
    hint: "Калечащее: каждое полное действие/движение — урон по увечью." },
  { id: "nullField", key: "nullField", name: "Нуль-поле", img: GI("cancel"),
    hint: "Психосилы не действуют на носителя / вокруг него." },
  { id: "frenzied", key: "frenzied", name: "Ярость", img: GI("burning-skull"),
    hint: "+10 WS/S/T/W, −20 BS/I/F; нельзя Избегать (с Боевой Яростью — без штрафа к I/F, Парирование доступно)." },
  { id: "dead", name: "Мёртв", img: GI("death-skull"), hint: "Выбыл из боя." },
  { id: "invisible", name: "Невидим", img: GI("invisible"), hint: "Атаки по нему −30 (или вслепую)." }
];
const BY_ID = new Map(WH_STATUSES.map(s => [s.id, s]));
const SYNCED = WH_STATUSES.filter(s => s.key);

/** Должна ли гореть «Мертва» по данным актора (null — не решаем за ГМа). */
function autoDead(actor) {
  const s = actor.system || {};
  if (actor.type === "horde") {
    const start = Number(s.magnitude?.start) || 0;
    return start > 0 ? (Number(s.magnitude?.value) || 0) <= 0 : null;
  }
  return null;
}

/** Какие значки должны висеть по листу. */
function wanted(actor) {
  const c = actor.system?.conditions;
  const out = new Map();
  if (c) for (const s of SYNCED) {
    let on = !!c[s.key];
    // Источник истины для усталости — fatigue.value > 0 (иначе conditions.fatigued залипает после отдыха).
    if (s.id === "fatigued") on = (Number(actor.system.fatigue?.value) || 0) > 0;
    out.set(s.id, on);
  }
  const dead = autoDead(actor);
  if (dead !== null) out.set("dead", dead);
  return out;
}

const hasStatus = (actor, id) => actor.effects.some(e => e.statuses?.has(id));

const _syncLocks = new Set();
const _syncPending = new Set();
const _syncingStatusKeys = new Set();

/** Быстрая no-op проверка: отличаются ли эффективные статусы на листе от текущих ActiveEffect актора. */
function needsStatusSync(actor) {
  if (!actor) return false;
  const fatigueOn = (Number(actor.system?.fatigue?.value) || 0) > 0;
  if (actor.system?.conditions && !!actor.system.conditions.fatigued !== fatigueOn) return true;
  const byStatus = new Map();
  for (const e of actor.effects) {
    if (!e?.statuses) continue;
    for (const st of e.statuses) byStatus.set(st, (byStatus.get(st) || 0) + 1);
  }
  for (const [id, on] of wanted(actor)) {
    const cnt = byStatus.get(id) || 0;
    if (on && cnt === 0) return true;
    if (!on && cnt > 0) return true;
    if (cnt > 1) return true;
  }
  if (actor.type === "horde" || actor.type === "vehicle") {
    const combat = game.combat;
    if (combat) {
      const wantDead = (byStatus.get("dead") || 0) > 0;
      const tokenId = actor.token?.id;
      for (const c of combat.combatants) {
        const match = tokenId ? c.tokenId === tokenId : (c.actorId === actor.id && c.token?.actorLink !== false);
        if (match && c.defeated !== wantDead) return true;
      }
    }
  }
  return false;
}

/** Привести значки к листу. Вызывает только активный ГМ. */
export async function syncStatuses(actor) {
  if (!actor || game.users.activeGM?.id !== game.user.id) return;
  const lockKey = actor.uuid || actor.id;
  if (_syncLocks.has(lockKey)) {
    _syncPending.add(lockKey);
    return;
  }
  _syncLocks.add(lockKey);
  try {
    const fatigueOn = (Number(actor.system?.fatigue?.value) || 0) > 0;
    if (actor.system?.conditions && !!actor.system.conditions.fatigued !== fatigueOn) {
      await actor.update({ "system.conditions.fatigued": fatigueOn }, { whStatusSync: true });
    }
    const toDeleteIds = [];
    const toEnable = [];
    for (const [id, on] of wanted(actor)) {
      const have = actor.effects.filter(e => e.statuses?.has(id));
      if (on && !have.length) toEnable.push(id);
      else if (!on && have.length) for (const e of have) toDeleteIds.push(e.id);
      else if (have.length > 1) for (const e of have.slice(1)) toDeleteIds.push(e.id);
    }
    if (toDeleteIds.length) {
      await actor.deleteEmbeddedDocuments("ActiveEffect", [...new Set(toDeleteIds)], { whStatusSync: true });
    }
    for (const id of toEnable) {
      const sKey = `${lockKey}::${id}`;
      _syncingStatusKeys.add(sKey);
      try {
        await actor.toggleStatusEffect(id, { active: true, overlay: id === "dead" });
      } finally {
        _syncingStatusKeys.delete(sKey);
      }
    }
    if (actor.type === "horde" || actor.type === "vehicle") await markDefeated(actor, hasStatus(actor, "dead"));
  } finally {
    _syncLocks.delete(lockKey);
    if (_syncPending.delete(lockKey)) {
      syncStatuses(actor).catch(err => console.warn("warhammer-dbc | syncStatuses:", err));
    }
  }
}

/** Участник боя (по токену актора) — побеждён/нет. */
async function markDefeated(actor, defeated) {
  const combat = game.combat;
  if (!combat) return;
  const tokenId = actor.token?.id;
  const cs = combat.combatants.filter(c => tokenId ? c.tokenId === tokenId : (c.actorId === actor.id && c.token?.actorLink !== false));
  const upd = cs.filter(c => c.defeated !== defeated).map(c => ({ _id: c.id, defeated }));
  if (upd.length) await combat.updateEmbeddedDocuments("Combatant", upd);
}

/** Значок в HUD токена → поле листа (кто щёлкнул, тот и пишет). */
async function statusToSheet(effect, on, options, userId) {
  if (userId !== game.user.id || options?.whStatusSync) return;
  const actor = effect.parent;
  if (!(actor instanceof Actor) || !actor.system?.conditions) return;
  const lockKey = actor.uuid || actor.id;
  const upd = {};
  for (const id of effect.statuses ?? []) {
    if (_syncingStatusKeys.has(`${lockKey}::${id}`)) continue;
    const s = BY_ID.get(id);
    if (!s?.key) continue;
    if (id === "fatigued") {
      const cur = Number(actor.system.fatigue?.value) || 0;
      if (on && cur < 1) upd["system.fatigue.value"] = 1;
      if (!on && cur > 0) upd["system.fatigue.value"] = 0;
      if (!!actor.system.conditions.fatigued !== on) upd["system.conditions.fatigued"] = on;
      continue;
    }
    if (!!actor.system.conditions[s.key] !== on) upd[`system.conditions.${s.key}`] = on;
    if (s.rounds && on && !(Number(actor.system.conditions[s.rounds]) > 0)) upd[`system.conditions.${s.rounds}`] = 1;
    if (s.rounds && !on && Number(actor.system.conditions[s.rounds]) !== 0) upd[`system.conditions.${s.rounds}`] = 0;
    if (s.level && on && !(Number(actor.system.conditions[s.level]) > 0)) upd[`system.conditions.${s.level}`] = 1;
    if (s.level && !on && Number(actor.system.conditions[s.level]) !== 0) upd[`system.conditions.${s.level}`] = 0;
    if (id === "burning" && !on && actor.getFlag?.(SYS, "burningFormula")) {
      upd[`flags.${SYS}.-=burningFormula`] = null;
    }
  }
  if (Object.keys(upd).length) await actor.update(upd, { whStatusSync: true });
}

let _statusesRegistered = false;

export function registerStatuses() {
  if (_statusesRegistered) return;
  _statusesRegistered = true;
  CONFIG.statusEffects = WH_STATUSES.map(s => ({ id: s.id, name: s.name, img: s.img, hud: true, description: s.hint }));
  CONFIG.specialStatusEffects.DEFEATED = "dead";
  game.settings.register(SYS, "statusIconsMigrated", { scope: "world", config: false, type: Number, default: 0 });
  Hooks.once("ready", () => { setTimeout(migrateStatusIcons, 6000); });

  Hooks.on("updateActor", (actor, change, options) => {
    if (options?.whStatusSync || game.users.activeGM?.id !== game.user.id) return;
    if (!foundry.utils.hasProperty(change, "system")) return;
    const sys = change.system;
    if ((sys.conditions || sys.fatigue || sys.magnitude) && needsStatusSync(actor)) {
      syncStatuses(actor).catch(err => console.warn("warhammer-dbc | syncStatuses:", err));
    }
  });
  Hooks.on("createActiveEffect", (effect, options, userId) => statusToSheet(effect, true, options, userId));
  Hooks.on("deleteActiveEffect", (effect, options, userId) => statusToSheet(effect, false, options, userId));
  // Новый токен на сцене / начало боя — подтянуть значки (листы могли
  // накопить состояния до того, как синхронизация появилась).
  Hooks.on("createCombatant", (c) => {
    if (c.actor && game.users.activeGM?.id === game.user.id) {
      syncStatuses(c.actor).catch(err => console.warn("warhammer-dbc | syncStatuses:", err));
    }
  });
  Hooks.once("ready", () => {
    if (game.users.activeGM?.id !== game.user.id) return;
    for (const c of game.combat?.combatants ?? []) {
      if (c.actor) syncStatuses(c.actor).catch(err => console.warn("warhammer-dbc | syncStatuses:", err));
    }
  });
}

/** Подсказка состояния (для трекера и карточек). */
export const statusInfo = (id) => BY_ID.get(id) || null;

/** Значки, уже висящие на актёрах со старыми картинками ядра, переводятся на новые (активный ГМ, один раз на мир). */
async function migrateStatusIcons() {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  const VERSION = 1;
  if ((game.settings.get(SYS, "statusIconsMigrated") || 0) >= VERSION) return;
  const img = Object.fromEntries(WH_STATUSES.map(s => [s.id, s.img]));
  const actors = [...game.actors];
  for (const sc of game.scenes) for (const t of sc.tokens) if (!t.actorLink && t.actor) actors.push(t.actor);
  for (const a of actors) {
    const upd = [];
    for (const e of a.effects) {
      const id = [...(e.statuses || [])].find(x => img[x]);
      if (id && e.img !== img[id] && String(e.img || "").startsWith("icons/svg/")) upd.push({ _id: e.id, img: img[id] });
    }
    if (upd.length) await a.updateEmbeddedDocuments("ActiveEffect", upd, { whStatusSync: true }).catch(err => console.warn("warhammer-dbc | migrateStatusIcons:", err));
  }
  await game.settings.set(SYS, "statusIconsMigrated", VERSION).catch(err => console.warn("warhammer-dbc | statusIconsMigrated:", err));
}
