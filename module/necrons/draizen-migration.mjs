// module/necrons/draizen-migration.mjs
// ════════════════════════════════════════════════════════════════════════
//  Безопасная, идемпотентная авто-миграция Некрокузнеца «Драйзен» (и других
//  персонажей со старыми чертами Некрокузнеца из Liber Noctis) на актуальные
//  правила «Liber Aeternum» (стр. 96–102).
//   • Астартес (Драйзен): заменяет незаконный Фрейм на не-фреймовый
//     «Панцирный Контур Расхитителя Гробниц»;
//   • Дедуплицирует устаревшие дубликаты трейтов;
//   • Официально прописывает «Некрокузнец» в system.eliteArchetypes;
//   • Определяет стадию (для Драйзена с Regeneration 1 и Inf 34 → Стадия 1)
//     и выдаёт Machine (1) + встроенные Когти Некродермиса (1d10+5 E, Pen 5);
//   • НЕ трогает XP, раны, характеристики, Очки Судьбы/Бесчестия,
//     кастомное оружие, броню, импланты и таланты;
//   • Пропускает «Драйзен 2.0» и любых актёров без черт Некрокузнеца.
// ════════════════════════════════════════════════════════════════════════
import { NECRON_BOOK, NECRON_SRC } from "../constants/necrons/core.mjs";
import {
  NECRO_CORE_TRAITS, NECRO_CARAPACE_TRAIT, NECRO_FRAME_TRAIT,
  NECRO_STAGE_GRANTS, NECRO_STAGE_TRAITS
} from "../constants/necrons/elites-necrosmith.mjs";

const SYS = "warhammer-dbc";
export const DRAIZEN_MIGRATION_FLAG = "necrosmithAeternumV1Migrated";
export const DRAIZEN_CANONICAL_ID = "hnDWKsHufYhBkyCV";
export const DRAIZEN_SKIP_ID = "88hm6HBIpSAEnvQ5";

const LEGACY_NECROSMITH_TRAIT_RE = [
  /^фрейм[:\s]+расхитителя гробниц$/i,
  /^пустая оболочка(?: \(изъян\))?$/i,
  /^(?:broken protocol\s*\/\s*)?взломанный протокол$/i,
  /^(?:sealed core\s*\/\s*)?запечатанное ядро$/i,
  /^(?:necrodermis symbiosis\s*\/\s*)?симбиоз с некродермисом$/i,
  /^симбиоз с некродермисом и запечатанное ядро$/i
];

function isLegacyNecrosmithTraitName(name) {
  const clean = String(name || "").trim();
  return LEGACY_NECROSMITH_TRAIT_RE.some(re => re.test(clean));
}

function actorItemsArray(actor) {
  if (!actor?.items) return [];
  return Array.isArray(actor.items) ? actor.items : [...actor.items];
}

function legacyItem(i) {
  const f = i.flags?.[SYS];
  return i.type === "trait" && !f?.liberAeternum && !f?.lockSync && !f?.manualFields
    && i.system?.book !== NECRON_BOOK && isLegacyNecrosmithTraitName(i.name);
}

function hasNecrosmithFootprint(actor) {
  const old = actorItemsArray(actor).filter(legacyItem);
  if (old.some(i => i.system?.book === "noctis" || i.flags?.[SYS]?.nlNecro != null) || new Set(old.map(i => i.name)).size >= 2) return true;
  const sys = actor?.system || {};
  const elites = Array.isArray(sys.eliteArchetypes) ? sys.eliteArchetypes : [];
  if (elites.some(e => /некрокузнец|necrosmith/i.test(String(e?.name || e || "")))) return true;
  if (/некрокузнец|necrosmith/i.test(String(sys.eliteArchetype || ""))) return true;
  return false;
}

export function isEligibleForDraizenMigration(actor) {
  if (!actor || actor.type !== "character" || actor.id===DRAIZEN_SKIP_ID) return false;
  if (actor.getFlag?.(SYS, DRAIZEN_MIGRATION_FLAG)) return false;
  return !actor.flags?.[SYS]?.lockSync && !actor.flags?.[SYS]?.manualFields && hasNecrosmithFootprint(actor);
}

function detectStage(actor, items) {
  const existingStage = Number(
    actor.getFlag?.(SYS, "necrosmithStage")
    ?? actor.getFlag?.(SYS, "necron")?.stage
    ?? actor.getFlag?.(SYS, "nl")?.necroStage
    ?? 0
  ) || 0;
  let stage = Math.max(0, Math.min(5, existingStage));
  const hasRegen = items.some(i => i.type === "trait" && /^regeneration\b|регенерация/i.test(String(i.name || "")));
  const hasMachine = items.some(i => i.type === "trait" && /^machine\b|машина/i.test(String(i.name || "")));
  if (stage < 1 && (hasRegen || hasMachine)) stage = 1;
  return stage;
}

/**
 * Мигрирует одного актёра на актуальную механику Некрокузнеца из Liber Aeternum (стр. 96–102).
 * Работает как в Foundry, так и в Node unit-тестах с mock-актором.
 */
export async function migrateDraizenActor(actor) {
  if (!isEligibleForDraizenMigration(actor)) {
    return { migrated: false, reason: actor?.getFlag?.(SYS, DRAIZEN_MIGRATION_FLAG) ? "already" : "ineligible" };
  }

  const items = actorItemsArray(actor);
  const race = String(actor.system?.race || "").toLowerCase();
  const carrier = /astartes|csm|space\s*marine|астартес|космодесант/i.test(race) ? "astartes" : "human";
  const stage = detectStage(actor, items);

  const obsolete = items.filter(legacyItem);
  const deleteIds = obsolete.map(i => i.id).filter(Boolean);
  const keptNames = new Set(
    items.filter(i => !deleteIds.includes(i.id)).map(i => String(i.name || "").trim().toLowerCase())
  );
  const hasName = (n) => keptNames.has(String(n || "").trim().toLowerCase());

  // 2. Готовим чистый набор предметов Liber Aeternum (без перезаписи существующих!)
  const toCreate = [];
  const pushIfMissing = (itemData) => {
    if (!hasName(itemData.name)) {
      toCreate.push(itemData);
      keptNames.add(itemData.name.trim().toLowerCase());
    }
  };

  // Носитель: Астартес → Панцирный Контур (НЕ Фрейм!), Человек → Фрейм Расхитителя Гробниц
  const carrierTrait = carrier === "astartes" ? NECRO_CARAPACE_TRAIT : NECRO_FRAME_TRAIT;
  pushIfMissing({ ...carrierTrait, flags: { [SYS]: { nlNecro: 0, liberAeternum: true } } });

  // 3 базовых трейта Некрокузнеца из Liber Aeternum
  for (const core of Object.values(NECRO_CORE_TRAITS)) {
    pushIfMissing({
      name: core.name,
      type: "trait",
      img: "systems/warhammer-dbc/assets/necron-icons/ic-arcana.webp",
      flags: { [SYS]: { nlNecro: 0, liberAeternum: true } },
      system: { book: NECRON_BOOK, source: `${NECRON_SRC} · Некрокузнец (стр. 96–102)`, description: core.benefit, benefit: core.benefit, notes: "", hasRating: false, rating: 0 }
    });
  }

  // Трейты пройденных Стадий (0..stage)
  for (let s = 0; s <= stage; s++) {
    const stTrait = NECRO_STAGE_TRAITS[s];
    if (stTrait) pushIfMissing({ ...stTrait, flags: { [SYS]: { nlNecro: s, liberAeternum: true } } });
  }

  // Machine (X), Regeneration (X) и Когти Некродермиса согласно стадии
  const grant = NECRO_STAGE_GRANTS[stage] || {};
  if (grant.machine) {
    const hasMachine = items.some(i => !deleteIds.includes(i.id) && i.type === "trait" && /^machine\b|машина/i.test(String(i.name || "")));
    if (!hasMachine) {
      pushIfMissing({
        name: `Machine / Машина (${grant.machine})`,
        type: "trait",
        img: "systems/warhammer-dbc/assets/necron-icons/ic-tomb-warden.webp",
        flags: { [SYS]: { nlNecro: stage, liberAeternum: true } },
        system: {
          book: NECRON_BOOK, source: `${NECRON_SRC} · Некрокузнец Ст.${stage}`,
          hasRating: true, rating: grant.machine,
          description: "Некродермисная оболочка Некрокузнеца (кап AP 14 с силовой бронёй; с Терминатором макс. +3 AP).",
          benefit: "Некродермисная оболочка Некрокузнеца (кап AP 14 с силовой бронёй; с Терминатором макс. +3 AP)."
        }
      });
    }
  }
  if (grant.regen) {
    const hasRegen = items.some(i => !deleteIds.includes(i.id) && i.type === "trait" && /^regeneration\b|регенерация/i.test(String(i.name || "")));
    if (!hasRegen) {
      pushIfMissing({
        name: `Regeneration / Регенерация (${grant.regen})`,
        type: "trait",
        img: "systems/warhammer-dbc/assets/necron-icons/ic-reanimation.webp",
        flags: { [SYS]: { nlNecro: stage, liberAeternum: true } },
        system: {
          book: NECRON_BOOK, source: `${NECRON_SRC} · Некрокузнец Ст.${stage}`,
          hasRating: true, rating: grant.regen,
          description: "Живой Металл поверх Machine (тест T +0 в начале хода).",
          benefit: "Живой Металл поверх Machine (тест T +0 в начале хода)."
        }
      });
    }
  }
  if (grant.claws) {
    const hasClaws = items.some(i => !deleteIds.includes(i.id) && i.type === "weapon" && /когти некродермиса/i.test(String(i.name || "")));
    if (!hasClaws) {
      pushIfMissing({
        name: "Когти Некродермиса",
        type: "weapon",
        img: "systems/warhammer-dbc/assets/necron-icons/ic-enmitic.webp",
        flags: { [SYS]: { nlNecro: stage, necroClaws: true, liberAeternum: true } },
        system: {
          book: NECRON_BOOK,
          source: `${NECRON_SRC} · Некрокузнец Ст.${stage}`,
          class: "Melee",
          damage: grant.claws.dmg,
          damageType: "Energy",
          penetration: grant.claws.pen,
          special: grant.claws.props,
          equipped: true,
          description: `Встроенные Когти Некродермиса (Стадия ${stage}, +S.b к урону; заменяют DNW; Liber Aeternum стр. 98).`
        }
      });
    }
  }

  if (toCreate.length) {
    const created = await actor.createEmbeddedDocuments("Item", toCreate);
    if (created?.length !== toCreate.length) throw Error("Неполная замена черт. Старые предметы сохранены.");
  }
  if (deleteIds.length) {
    // Снимок на случай восстановления индивидуального текста после миграции.
    if (!actor.flags?.[SYS]?.necrosmithLegacyBackup) await actor.update({
      ["flags."+SYS+".necrosmithLegacyBackup"]:obsolete.map(i=>i.toObject?.() || {name:i.name,type:i.type,system:i.system||{}})
    });
    await actor.deleteEmbeddedDocuments("Item", deleteIds);
  }

  // 3. Регистрируем элитный архетип «Некрокузнец» в system.eliteArchetypes и ставим флаги миграции
  const curElites = Array.isArray(actor.system?.eliteArchetypes) ? [...actor.system.eliteArchetypes] : [];
  const hasElite = curElites.some(e => /некрокузнец|necrosmith/i.test(String(e?.name || e || "")));
  if (!hasElite) {
    curElites.push({ name: "Некрокузнец", xp: 3500, order: curElites.length });
  }

  const updateData = {
    "system.eliteArchetypes": curElites,
    [`flags.${SYS}.necrosmithStage`]: stage,
    [`flags.${SYS}.necrosmithCarrier`]: carrier,
    [`flags.${SYS}.necron.stage`]: stage,
    [`flags.${SYS}.necron.carrier`]: carrier,
    [`flags.${SYS}.nl.necroStage`]: stage,
    [`flags.${SYS}.${DRAIZEN_MIGRATION_FLAG}`]: true
  };
  if (!actor.system?.eliteArchetype) {
    updateData["system.eliteArchetype"] = "Некрокузнец";
  }
  await actor.update(updateData);

  return {
    migrated: true,
    actorName: actor.name,
    carrier,
    stage,
    removedCount: deleteIds.length,
    addedCount: toCreate.length
  };
}

/** Проходит по всем персонажам мира (только ГМ на Hooks.once("ready")) и актуализирует Некрокузнецов. */
export async function runDraizenWorldMigration() {
  if (!globalThis.game?.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) return [];
  const actors = [...(globalThis.game?.actors || [])];
  const results = [];
  for (const actor of actors) {
    try {
      const res = await migrateDraizenActor(actor);
      if (res.migrated) results.push(res);
    } catch (err) {
      console.error(`Warhammer DBC | Авто-миграция Некрокузнеца (${actor?.name}):`, err);
    }
  }
  if (results.length) {
    const summary = results.map(r =>
      `<b>${r.actorName}</b> → ${r.carrier === "astartes" ? "Панцирный Контур Астартес" : "Фрейм"} · Стадия ${r.stage} (−${r.removedCount} устар. / +${r.addedCount} Liber Aeternum)`
    ).join("<br/>");
    globalThis.ui?.notifications?.info(`Некрокузнец актуализирован под Liber Aeternum (${results.length}).`);
    if (globalThis.ChatMessage?.create) {
      await globalThis.ChatMessage.create({
        whisper: [globalThis.game.user.id],
        content: `<div class="wh-roll-result ncr-chat-card"><div class="roll-header">Авто-миграция Liber Aeternum · Некрокузнец</div><div>${summary}<br/><small>XP, раны, характеристики, ОС/ОБ и всё снаряжение сохранены без изменений.</small></div></div>`
      });
    }
  }
  return results;
}
