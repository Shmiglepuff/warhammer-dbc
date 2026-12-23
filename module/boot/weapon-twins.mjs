// module/boot/weapon-twins.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { packIndex } from "../helpers/pack-cache.mjs";

/* ═══════════════ ДВУПРОФИЛЬНЫЕ ПРЕДМЕТЫ (снаряжение + оружие) ═══════════════
 * Часть снаряжения и инструментов имеет собственный боевой профиль
 * (Нартеций, Нуль Жезл, Икона Хаоса…). Он лежит отдельным предметом в
 * компендиуме оружия, а исходный предмет ссылается на него полем
 * system.linkedWeapon. Здесь эта пара живёт как одно целое: добавили один —
 * появился второй, удалили любой — ушли оба.
 *
 * Связь держится на флагах:
 *   twinId — у носителя (снаряжение/инструмент): id его боевого профиля;
 *   twinOf — у боевого профиля: id носителя.
 * Хуки, а не обработчик кнопки, — чтобы работали ВСЕ пути добавления:
 * библиотека, перетаскивание из компендиума, копирование листа.
 */
const TWIN_FLAG = "warhammer-dbc";
// id, чьё удаление мы инициировали сами: их хук должен промолчать, иначе
// пара начнёт удалять друг друга по кругу.
const _twinDeleting = new Set();

/**
 * Компактная таблица ссылок «предмет → боевой профиль» (19 каноничных пар из библиотек).
 * Исключает загрузку 224 КБ библиотек gear/tools/implants при создании каждого обычного предмета.
 */
export const STATIC_TWIN_BY_NAME = Object.freeze({
  "Animus Speculum / Анимус Спекулюм": "Арканный Глаз (Анимус Спекулюм)",
  "Narthecium / Нартеций": "Нартеций (рукопашный профиль)",
  "Chirurgeon Pack / Рюкзак Хирургеон": "Нартеций (рукопашный профиль)",
  "Bloodskull Heart / Сердце Кровавого Черепа": "Взрыв Сердца Кровавого Черепа",
  "Crystal Palm / Хрустальная Длань": "Хрустальная Длань (разбивание)",
  "Silver Fangs / Серебряные Клыки": "Серебряные Клыки (укус)",
  "Obsidian Web / Обсидиановая Паутина": "Обсидиановая Паутина (удар)",
  "Fire Extinguisher / Огнетушитель": "Огнетушитель (струя)",
  "Null Rod / Нуль Жезл": "Нуль Жезл",
  "Crystal Spire / Хрустальный Шпиль": "Хрустальный Шпиль (разрушение)",
  "Icon of Chaos / Икона Хаоса": "Икона Хаоса",
  "Venic Noose / Веническая Петля": "Веническая Петля (бросок)",
  "Glimmerstone / Проблескамень": "Проблескамень (облако)",
  "Exalted Icon / Возвышенная Икона": "Возвышенная Икона",
  "Force Rod / Психосиловой Жезл": "Психосиловой Жезл",
  "Blade Tines / Когти-Лезвия": "Когти-Лезвия (имплант)",
  "Sonic Shrieker / Звуковой Крикун": "Звуковой Крикун (имплант)",
  "Pteraxii Talons / Когти Птераксии": "Когти Птераксии (имплант)",
  "Prehensile Dataspike / Цепкий Даташип": "Цепкий Даташип (имплант)",
  "Mnemonic Inload Spike / Мнемонический Загрузочный Шип": "Mnemonic Inload Spike (имплант) / Мнемонический Загрузочный Шип (имплант)",
  "Metalican Lung / Металиканские Лёгкие": "Metalican Lung Exhale / Активный Выдох Металиканских Лёгких",
  "Somatic Arsenal / Соматический Арсенал": "Соматический Арсенал (биооружие)",
  "Living Blood / Живая Кровь": "Кровавое Оружие (Живая Кровь)",
  "Grasping Talons / Хватающие Когти": "Хватающие Когти (биоимплант)",
  "Monoclaws / Монокогти": "Монокогти (биоимплант)",
  "Razorwing Wings / Крылья Бритвокрыла": "Крылья Бритвокрыла (метание перьев)",
  "Beak Sprayer / Клюв-Разбрызгиватель": "Клюв-Разбрызгиватель (биоимплант)"
});

function _twinLinkByName(name) {
  return STATIC_TWIN_BY_NAME[name] || "";
}

/** Ищет предмет оружия в компендиуме по точному имени. */
async function _twinLookup(name) {
  const pack = game.packs.get("warhammer-dbc.weapons");
  if (!pack) return null;
  const idx = await packIndex("warhammer-dbc.weapons");
  const hit = idx.find(e => e.name === name);
  return hit ? await pack.getDocument(hit._id) : null;
}

if (typeof globalThis.Hooks?.on === "function") {
Hooks.on("createItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;
  try {
    // Ссылку берём из предмета, а если её там нет — из библиотеки по имени.
    // Компендиум мог быть засеян до появления поля, и полагаться только на
    // него нельзя: пара просто молча не создавалась бы.
    const link = item.system?.linkedWeapon
      || (["gear", "tool", "implant", "cybernetic"].includes(item.type) ? await _twinLinkByName(item.name) : "");
    if (!link) return;
    // Сам боевой профиль второго профиля не порождает.
    if (item.getFlag(TWIN_FLAG, "twinOf")) return;
    // Предмет мог быть удалён, пока грузились библиотеки.
    if (!actor.items.get(item.id)) return;
    // Уже есть симметричная пара именно для этого предмета — не плодим.
    // При дублировании предмета скопированный twinId указывает на чужого двойника (twinOf !== item.id):
    // такой дубликат обязан получить собственного двойника.
    const existingTwinId = item.getFlag(TWIN_FLAG, "twinId");
    const existingTwin = existingTwinId ? actor.items.get(existingTwinId) : null;
    if (existingTwin && existingTwin.getFlag(TWIN_FLAG, "twinOf") === item.id) return;
    if (actor.items.some(i => i.getFlag(TWIN_FLAG, "twinOf") === item.id)) return;

    const doc = await _twinLookup(link);
    if (!doc) {
      return ui.notifications?.warn(
        `«${item.name}»: боевой профиль «${link}» не найден в компендиуме оружия.`);
    }
    // Повторная проверка после асинхронного поиска в компендиуме (защита от осиротевшего двойника).
    if (!actor.isToken && !actor.pack && game.actors?.get?.(actor.id) !== actor) return;
    if (!actor.items.get(item.id)) return;
    if (actor.items.some(i => i.getFlag(TWIN_FLAG, "twinOf") === item.id)) return;

    const obj = doc.toObject();
    delete obj._id;
    foundry.utils.setProperty(obj, `flags.${TWIN_FLAG}.twinOf`, item.id);
    const [made] = await actor.createEmbeddedDocuments("Item", [obj]);
    if (!made) return;
    if (!actor.items.get(item.id)) {
      // Носитель удалили во время await createEmbeddedDocuments — убираем осиротевшего двойника.
      _twinDeleting.add(made.id);
      try {
        await actor.deleteEmbeddedDocuments("Item", [made.id]);
      } finally {
        _twinDeleting.delete(made.id);
      }
      return;
    }
    try {
      await item.setFlag(TWIN_FLAG, "twinId", made.id);
    } finally {
      if (actor.items.get(item.id)?.getFlag(TWIN_FLAG, "twinId") !== made.id && actor.items.has(made.id)) {
        _twinDeleting.add(made.id);
        try { await actor.deleteEmbeddedDocuments("Item", [made.id]); }
        finally { _twinDeleting.delete(made.id); }
      }
    }
  } catch (err) {
    console.error("Warhammer DBC | weapon-twins createItem:", err);
  }
});

Hooks.on("deleteItem", async (item, options, userId) => {
  if (game.user.id !== userId) return;
  const actor = item.parent;
  if (!(actor instanceof Actor)) return;
  // Это удаление затеяли мы сами — второй раз по кругу не идём.
  if (_twinDeleting.delete(item.id)) return;
  const twinId = item.getFlag(TWIN_FLAG, "twinId")
    || actor.items.find(i => i.getFlag(TWIN_FLAG, "twinOf") === item.id)?.id;
  const twinOf = item.getFlag(TWIN_FLAG, "twinOf");
  const partnerId = twinId || twinOf;
  if (!partnerId) return;
  const partner = actor.items.get(partnerId);
  if (!partner) return;
  // Проверка симметрии обратной ссылки: удаление дубликата никогда не сносит двойника/носителя оригинала.
  const isSymmetric = twinId
    ? partner.getFlag(TWIN_FLAG, "twinOf") === item.id
    : partner.getFlag(TWIN_FLAG, "twinId") === item.id;
  if (!isSymmetric) return;
  _twinDeleting.add(partnerId);
  try {
    const deleted = await actor.deleteEmbeddedDocuments("Item", [partnerId]);
    if (!Array.isArray(deleted) || !deleted.length) {
      _twinDeleting.delete(partnerId);
    }
  } catch (err) {
    console.error("Warhammer DBC | не удалось удалить парный предмет", err);
  } finally {
    _twinDeleting.delete(partnerId);
  }
});
}
