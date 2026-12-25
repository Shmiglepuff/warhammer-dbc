// module/loyalists/boot.mjs
// ════════════════════════════════════════════════════════════════════════
//  Книга Трона — интеграция в движок бросков (зеркало module/nightlords/boot.mjs):
//   • TEST_MOD_PROVIDERS: активные Молитвы, Безумие (гражданские), Пуританин/Радикал,
//     Санкционированный псайкер, Почитаемый, имперское снаряжение и Происхождения;
//   • ATTACK_CTX_PROVIDERS + ROLL_FX_PROVIDERS: Живой Святой (Сосуд Императора),
//     Sanctified Flesh, Клятва Моментус (Кустодий), активные боевые Молитвы,
//     заряды Элитного Двигателя;
//   • PSY_FX_PROVIDERS: заряды Элитного Двигателя, Связанный Душой, Руны Сигиллитов;
//   • loyalFearMods(actor): Молитвы, Чётки, Мир-Храм, Unshakeable Faith.
// ════════════════════════════════════════════════════════════════════════
import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS, ROLL_FX_PROVIDERS, PSY_FX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { isActiveGearOrTool } from "../combat/armor-mods.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { isLoyalist, insanityOf, corOf } from "./corruption.mjs";
import { peekLoyalEngineCharge, takeLoyalEngineCharge } from "./engine.mjs";
import { SYS } from "./shared.mjs";

const SOCIAL = new Set(["charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"]);
const _actorItems = (a) => {
  if (!a?.items) return [];
  if (Array.isArray(a.items)) return a.items;
  if (Array.isArray(a.items.contents)) return a.items.contents;
  return [...a.items];
};
const hasItem = (a, rx, type = null) => _actorItems(a).some(i => (!type || i.type === type) && rx.test(String(i.name || "")));

/** Проверяет, что предмет снаряжения/брони/мода действительно надет или экипирован (аналог isActiveGearOrTool). */
export function isEquippedLoyalItem(actor, item) {
  if (!item) return false;
  if (item.type === "gear" || item.type === "tool") return isActiveGearOrTool(item);
  if (item.type === "armor") return item.system?.equipped === true;
  if (item.type === "armorMod") {
    if (!item.system?.installedOn) return false;
    if (item.system.activatable && !item.system.active) return false;
    const host = actor?.items?.get?.(item.system.installedOn)
      || _actorItems(actor).find(a => a.type === "armor" && (a.id === item.system.installedOn || a._id === item.system.installedOn));
    return !!host?.system?.equipped;
  }
  const s = item.system || {};
  return s.equipped !== false && s.worn !== false;
}
const hasEquippedItem = (a, rx) => _actorItems(a).some(i => rx.test(String(i.name || "")) && isEquippedLoyalItem(a, i));

const _chargeQueues = new WeakMap();
let _registered = false;

function queueChargeTake(actor, kind) {
  if (!actor) return;
  const prev = _chargeQueues.get(actor) || Promise.resolve();
  const next = prev
    .then(() => takeLoyalEngineCharge(actor, kind))
    .catch(err => console.error("Warhammer DBC | takeLoyalEngineCharge:", err));
  _chargeQueues.set(actor, next);
  return next;
}

/** Проверяет, есть ли на акторе уже активный ActiveEffect от Молитвы (во избежание двойного счёта). */
function _hasActiveFaithPrayerAE(actor) {
  const ef = actor?.effects;
  if (!ef) return false;
  const list = Array.isArray(ef) ? ef : (Array.isArray(ef.contents) ? ef.contents : [...ef]);
  return list.some(e => !e?.disabled && Boolean(e.getFlag?.(SYS, "faithPrayer") || e.flags?.[SYS]?.faithPrayer));
}

/** Возвращает активную Молитву { item, rounds, allies } или null. */
export function activePrayerOf(actor) {
  const f = actor?.getFlag?.(SYS, "activePrayer");
  if (!f?.id || !(Number(f.rounds) > 0)) return null;
  const item = actor.items?.get(f.id);
  return item ? { item, rounds: Number(f.rounds) || 0, allies: Number(f.allies) || 0 } : null;
}

/** Модификаторы Книги Трона Revised для тестов Страха / Шока / Подавления (стр. 190–191, 204). */
export function loyalFearMods(actor) {
  if (!actor || actor.type !== "character") return [];
  const out = [];
  const ap = _hasActiveFaithPrayerAE(actor) ? null : activePrayerOf(actor);
  if (ap) {
    const n = ap.item.name;
    if (/Император Защищает|Только Смерть Освобождает|Гимн Крестового|Плач Покаяния|Псалом Непоколебимых|Гимн Стойкост/i.test(n)) {
      const note = /Гимн Крестового/i.test(n) ? " (во время Натиска)" : "";
      out.push({ label: `Молитва «${n}»${note} (${ap.rounds} р.) — Книга Трона`, mod: 10, auto: !note });
    }
    if (/Рука Милосердия/i.test(n)) {
      out.push({ label: `Молитва «${n}» (при виде раненых союзников, ${ap.rounds} р.) — Книга Трона`, mod: 10, auto: false });
    }
  }
  if (isLoyalist(actor) && /Мир-Храм/i.test(String(actor.system?.loyalOrigin || "")))
    out.push({ label: "Мир-Храм: +10 против Страха демонов/колдовства (Книга Трона)", mod: 10, auto: false });
  // Чётки (Revised, стр. 204): только 1/сцену переброс проваленного теста Страха — БЕЗ +10!
  return out;
}

export function registerLoyalistMechanics() {
  if (_registered) return;
  _registered = true;
  // ── 1. Модификаторы тестов навыков и характеристик ──────────────────────
  TEST_MOD_PROVIDERS.push((actor, { skillKey, charKey }) => {
    if (!actor || actor.type !== "character") return [];
    const out = [];
    const loyal = isLoyalist(actor);
    const sys = actor.system || {};

    // Активная Молитва Воодушевления (legacy fallback, только если нет активного faithPrayer AE)
    const ap = _hasActiveFaithPrayerAE(actor) ? null : activePrayerOf(actor);
    if (ap) {
      const pn = ap.item.name;
      if (skillKey === "command" && /Пастыр|Воодушев|Команд/i.test(pn))
        out.push({ key: "loy-pr-cmd", label: `Молитва «${pn}»`, mod: 10, auto: true });
      if (skillKey === "survival" && /Странник|Пут/i.test(pn))
        out.push({ key: "loy-pr-surv", label: `Молитва «${pn}»`, mod: 10, auto: true });
      if (skillKey === "medicae" && /Милосерд|Исцел/i.test(pn))
        out.push({ key: "loy-pr-med", label: `Молитва «${pn}»`, mod: 10, auto: true });
      if (charKey === "wp" && /Изгнан|Очищ/i.test(pn))
        out.push({ key: "loy-pr-wp", label: `Молитва «${pn}» (против Варпа/демонов)`, mod: 10, auto: false });
      if (charKey === "t" && /Молитва Мученика/i.test(pn))
        out.push({ key: "loy-pr-martyr", label: `Молитва «${pn}» (Усталость/Оглушение/Яды/Болезни/Кровотечение)`, mod: 10, auto: false });
    }

    if (loyal) {
      // Безумие (Revised, стр. 195): −5 за каждые 20 Безумия (макс. −20) ко ВСЕМ соц. тестам (кроме Intimidate и боевого Command) с имперцами вне отряда.
      const insPen = Math.min(20, Math.floor(insanityOf(actor) / 20) * 5);
      if (insPen > 0 && SOCIAL.has(skillKey) && skillKey !== "intimidate")
        out.push({ key: "loy-ins-civ", label: `Безумие (${insanityOf(actor)}): с имперцами вне отряда${skillKey === "command" ? " (вне боя)" : ""}`, mod: -insPen, auto: false });
      if (insanityOf(actor) >= 60 && charKey === "wp")
        out.push({ key: "loy-ins-60", label: "Безумие 60+: против Одержимости / Тирании Бога", mod: -10, auto: false });

      // Пуританин / Радикал (гл. II)
      if (sys.loyalMindset === "puritan" && charKey === "wp")
        out.push({ key: "loy-pur-cor", label: "Пуританин: сопротивление Порче", mod: 10, auto: false });
      if (sys.loyalMindset === "radical" && SOCIAL.has(skillKey))
        out.push({ key: "loy-rad-soc", label: "Радикал: общение с пуританами", mod: -10, auto: false });

      // Санкционированный псайкер Схоластики Псайкана: −10 социальные с обычными имперцами (гл. V, стр. 131)
      if ((sys.isPsyker || Number(sys.psyker?.rating) > 0) && !["astartes", "custodes"].includes(sys.race) && SOCIAL.has(skillKey))
        out.push({ key: "loy-sanc-soc", label: "Санкционированный псайкер: с обычными имперцами", mod: -10, auto: false });

      // Традиция Веры «Путь Очищения»
      if (sys.imperialFaith?.traditionKey === "purification" && skillKey === "intimidate")
        out.push({ key: "loy-faith-pur", label: "Путь Очищения: против еретиков и мутантов", mod: 10, auto: false });

      // Почитаемый (гл. VII): +10 к Реквизиции у Экклезиархии и Сороритас
      if ((Number(sys.sainthood) || 0) >= 1 && charKey === "inf")
        out.push({ key: "loy-ven-inf", label: "Почитаемый: Реквизиция у Экклезиархии / Сороритас", mod: 10, auto: false });

      // Происхождение (гл. II)
      const orig = String(sys.loyalOrigin || "");
      if (/Мир-Кузница/i.test(orig) && charKey === "inf")
        out.push({ key: "loy-orig-forge", label: "Мир-Кузница: Реквизиция у Механикус", mod: 10, auto: false });
      if (/Мир Смерти/i.test(orig) && skillKey === "survival")
        out.push({ key: "loy-orig-dw", label: "Мир Смерти: враждебная среда", mod: 10, auto: false });
      if (/Мир-Улей/i.test(orig) && (skillKey === "stealth" || skillKey === "awareness"))
        out.push({ key: "loy-orig-hive", label: "Мир-Улей: в толпе и переходах улья", mod: 10, auto: false });
    }

    // Имперское снаряжение (гл. VIII) — только если предмет действительно надет / экипирован
    if ((skillKey === "stealth" || skillKey === "acrobatics") && hasEquippedItem(actor, /Синскин|Synskin/i))
      out.push({ key: "loy-synskin", label: "Синскин", mod: 10, auto: true });
    if (skillKey === "intimidate" && hasEquippedItem(actor, /Шлем-Череп|Skull Helm/i))
      out.push({ key: "loy-skullhelm", label: "Шлем-Череп", mod: 10, auto: true });
    if (skillKey === "commonLore" && hasEquippedItem(actor, /Священный Текст|Священное Писание|Sacred Text/i))
      out.push({ key: "loy-sacredtext", label: "Священный Текст (Имперский Культ)", mod: 10, auto: false });
    if (charKey === "inf" && hasEquippedItem(actor, /Инсигния Ордоса|Розетта|Значок Арбитра|Патент Вольного/i))
      out.push({ key: "loy-insignia", label: "Имперская инсигния / Ордер (Давление и Реквизиция)", mod: 10, auto: false });

    // Заряд Элитного Двигателя на защиту (Избегание / Парирование) и Ментальный Подпор (W: Страх/Подавление/психосилы)
    const ch = peekLoyalEngineCharge(actor);
    if (ch?.def && (skillKey === "dodge" || skillKey === "parry")) {
      const defNm = ch.defName || ch.name;
      out.push({ key: "loy-eng-def", talent: defNm, label: `Двигатель (${defNm})`, mod: ch.def, auto: true });
    }
    if (ch?.mentalDef && charKey === "wp") {
      const mNm = ch.mentalDefName || ch.name;
      out.push({
        key: "loy-eng-mental",
        talent: mNm,
        label: `Двигатель (${mNm}: Страх/Подавление/ментальные силы${ch.mentalDefReroll ? " + переброс" : ""})`,
        mod: ch.mentalDef,
        auto: false
      });
    }

    return out;
  });

  // ── 2. Модификаторы атак (окно атаки) ──────────────────────────────────
  ATTACK_CTX_PROVIDERS.push((actor, weapon, { isMelee }, res) => {
    if (!actor || actor.type !== "character") return;
    const sys = actor.system || {};

    // Кустодий — Клятва Моментус (+10 к атакам по цели Клятвы)
    if (hasItem(actor, /Клятва Моментус|Oath of Momentus/i, "trait"))
      res.hit.push({ key: "loy-cust-oath", label: "Клятва Моментус (цель Клятвы)", mod: 10, auto: false });

    // Живой Святой (Сосуд Императора, Cor 0, не подавлен): +1d10 против демонов
    const saintSup = corOf(actor) > 0 || !!actor.getFlag?.(SYS, "saintSuppressed");
    if ((Number(sys.sainthood) || 0) >= 3 && !saintSup)
      res.toggles.push({ key: "loy-saint-vessel", label: "Сосуд Императора: цель — демон (+1d10 урона, Sanctified)" });

    // Активная боевая Молитва (Revised, стр. 190 — legacy fallback, только если нет активного faithPrayer AE)
    const ap = _hasActiveFaithPrayerAE(actor) ? null : activePrayerOf(actor);
    if (ap) {
      const pn = ap.item.name;
      if (isMelee && /Гимн Крестового/i.test(pn))
        res.hit.push({ key: "loy-pr-melee", label: `Молитва «${pn}» (Натиск)`, mod: 10, auto: false });
      if (/Литания Ненависти/i.test(pn))
        res.hit.push({ key: "loy-pr-hate", label: `Молитва «${pn}» (названный враг)`, mod: 10, auto: false });
      if (!isMelee && /Наставление Воина/i.test(pn))
        res.hit.push({ key: "loy-pr-aim", label: `Молитва «${pn}» (без движения)`, mod: 10, auto: false });
    }

    // Заряд Элитного Двигателя
    const ch = peekLoyalEngineCharge(actor);
    const atkNm = ch?.atkName || ch?.name || "";
    if (ch?.atkHit && (!ch.atkChar || ch.atkChar === (isMelee ? "ws" : "bs")))
      res.hit.push({ key: "loy-eng-hit", label: `Двигатель (${atkNm})`, mod: ch.atkHit, auto: true });
    if (ch?.atkDice || ch?.atkDmg || ch?.atkPen) {
      const desc = [
        ch.atkDice ? `+${ch.atkDice}d10 урон` : "",
        ch.atkDmg ? `+${ch.atkDmg} урон` : "",
        ch.atkPen ? `+${ch.atkPen} Pen` : ""
      ].filter(Boolean).join(", ");
      res.toggles.push({ key: "loy-eng-atk", label: `Двигатель (${atkNm}): ${desc}` });
    }
  });

  // ── 3. Эффекты броска атаки (урон / Pen / свойства) ─────────────────────
  ROLL_FX_PROVIDERS.push((ctx) => {
    const { actor, weapon, toggles = [] } = ctx;
    if (!actor || actor.type !== "character") return null;
    const out = [];
    const sys = actor.system || {};

    // Живой Святой: всё оружие Sanctified (при Cor 0 и без подавления), против демонов +1d10
    const saintSup = corOf(actor) > 0 || !!actor.getFlag?.(SYS, "saintSuppressed");
    const hasActiveSanctifiedFlesh = actor.items?.some?.(i =>
      i.type === "trait"
      && /Sanctified Flesh|Освящ[её]нная Плоть/i.test(String(i.name || ""))
      && !(i.getFlag?.(SYS, "saintNature") && saintSup)
    );
    if ((Number(sys.sainthood) || 0) >= 3 && !saintSup) {
      const vsDaemon = toggles.includes("loy-saint-vessel");
      out.push({
        props: [{ key: "sanctified" }],
        bonusDice: vsDaemon ? 1 : 0,
        label: vsDaemon ? "Сосуд Императора: Sanctified, +1d10 по демону" : "Сосуд Императора: Sanctified"
      });
    } else if (hasActiveSanctifiedFlesh
      && (!weapon || /natural|естествен|когт|укус|клык|рог|безоруж/i.test(`${weapon.name || ""} ${weapon.system?.special || ""}`))) {
      out.push({ props: [{ key: "sanctified" }], label: "Sanctified Flesh: безоружные/естественные атаки освящены (демоны в контакте или Борьбе получают 1d5 непогл. E Sanctified в начале каждого Хода)" });
    }

    // Заряд Элитного Двигателя — НЕ сжигаем на превью; списываем только при commit === true либо в createChatMessage!
    const ch = peekLoyalEngineCharge(actor);
    if (ch && (!ch.atkChar || ch.atkChar === (ctx.isMelee ? "ws" : "bs")) && (ch.atkDice || ch.atkDmg || ch.atkPen || ch.atkHit)) {
      if (toggles.includes("loy-eng-atk") || ch.atkHit) {
        out.push({
          bonusDice: ch.atkDice || 0,
          dmg: ch.atkDmg || 0,
          pen: ch.atkPen || 0,
          label: `${ch.atkName || ch.name}`
        });
        if (ctx?.commit === true) {
          queueChargeTake(actor, "atk");
        }
      }
    }
    return out;
  });

  // ── 4. Психосилы (Элитный Двигатель + Книга Трона гл. V) ───────────────
  PSY_FX_PROVIDERS.push((actor, power, fx) => {
    if (!actor || actor.type !== "character") return;
    const ch = peekLoyalEngineCharge(actor);
    if (ch && (ch.psyEpr || ch.psyPhen || ch.psyTest)) {
      fx.ePR = (fx.ePR || 0) + (ch.psyEpr || 0);
      fx.phenMod += ch.psyPhen || 0;
      fx.testMod += ch.psyTest || 0;
      fx.notes.push(`${ch.psyName || ch.name}: ${[ch.psyEpr ? `+${ch.psyEpr} эPR` : "", ch.psyTest ? `+${ch.psyTest} тест` : "", ch.psyPhen ? `${ch.psyPhen} Феномены` : ""].filter(Boolean).join(", ")}`);
    }
    if (hasItem(actor, /Soul[\s-]?Bound|Связанн(?:ый|ая)\s+Душ|Душесвязан/i, "trait")) {
      fx.phenMod -= 10;
      fx.notes.push("Связанный Душой: −10 к Феноменам");
    }
  });

  // Снимаем боевые / пси / защитные заряды только после реальной публикации карточки броска в чат
  if (typeof Hooks !== "undefined") {
    Hooks.on("createChatMessage", (msg, _options, userId) => {
      if (userId && userId !== game.user?.id) return;
      const atk = msg.getFlag?.(SYS, "attack");
      const hasExplicitAtkUuid = Boolean(atk?.actorUuid || atk?.tokenUuid);
      const hasSpeakerToken = Boolean(msg.speaker?.token);
      let actor = null;
      if (hasExplicitAtkUuid) {
        actor = resolveActor({ uuid: atk.actorUuid || atk.tokenUuid });
        if (!actor) return;
      } else if (hasSpeakerToken) {
        actor = ChatMessage.getSpeakerActor?.(msg.speaker)
          ?? resolveActor({ sceneId: msg.speaker?.scene, tokenId: msg.speaker?.token });
        if (!actor) return;
      } else {
        actor = (atk?.actorId ? resolveActor({ id: atk.actorId }) : null)
          ?? ChatMessage.getSpeakerActor?.(msg.speaker)
          ?? resolveActor({ id: msg.speaker?.actor });
      }
      if (!actor?.isOwner) return;
      const ch = peekLoyalEngineCharge(actor);
      if (!ch) return;

      // 1) Реальная атака (карточка с флагом attack)
      if (atk && (!ch.atkChar || ch.atkChar === atk.charKey) && (ch.atkDice || ch.atkDmg || ch.atkPen || ch.atkHit)) {
        const toggles = Array.isArray(atk.opts?.talentToggles) ? atk.opts.talentToggles : [];
        if (toggles.includes("loy-eng-atk") || ch.atkHit) {
          queueChargeTake(actor, "atk");
        }
      }

      // Описание своей атаки содержит ссылки на Уклонение и Подавление.
      // Они относятся к цели, а не к защитным броскам атакующего.
      if (atk) return;
      const content = String(msg.content || "");
      // 2) Реальная манифестация психосилы (строго НЕ встречная карточка сопротивления!)
      if (ch.psyEpr || ch.psyPhen || ch.psyTest) {
        const isOpposedResist = /<div class="roll-header">[\s\S]*?(?:Сопротивление|Нуль-поле)(?![\p{L}\p{N}_])/iu.test(content);
        const isPsyCast = !!msg.getFlag?.(SYS, "psyCast")
          || (!isOpposedResist && /wh-roll-result[\s\S]*?(?:<div class="roll-header">[\s\S]*?Психосила:|<div class="roll-dice">[\s\S]*?Психотест(?![\p{L}\p{N}_]))/iu.test(content));
        if (isPsyCast) {
          queueChargeTake(actor, "psy");
        }
      }

      // 3) Защитный бросок (Уклонение / Парирование)
      if (ch.def && /<div class="roll-header">[\s\S]*?(?:Уклонение|Парирование)(?![\p{L}\p{N}_])/iu.test(content)) {
        queueChargeTake(actor, "def");
      }

      // 4) Ментальный Подпор (Страх / Подавление / Сопротивление психосиле)
      if (ch.mentalDef && /<div class="roll-header">[\s\S]*?(?:Страх|Подавление|Сопротивление)(?![\p{L}\p{N}_])/iu.test(content)) {
        queueChargeTake(actor, "mentalDef");
      }
    });
  }
}
