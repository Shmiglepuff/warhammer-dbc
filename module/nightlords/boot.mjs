// module/nightlords/boot.mjs
// ════════════════════════════════════════════════════════════════════════
//  Liber Noctis — автоматизация механик Повелителей Ночи в Foundry.
//   • модификаторы тестов и атак (Ужас сцены, свет, Приговор, трофеи, снаряжение);
//   • сокет: игроки просят активного ГМа изменить Ужас/свет сцены;
//   • бой: распад Ужаса без действий Повелителей Ночи, дезертирство Орд при 6+;
//   • виджет «НОЧЬ» поверх сцены.
// ════════════════════════════════════════════════════════════════════════
import { TALENT_MECH, TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS, ROLL_FX_PROVIDERS, PSY_FX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { gi } from "../helpers/gi.mjs";
import { validateNightOp, registerGmRequestHandler, sendGmRequest, installGmRelay } from "../helpers/socket-auth.mjs";
import { hasElite } from "../helpers/elites.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { isActiveGearOrTool } from "../combat/armor-mods.mjs";
import { isHelmetModSuppressed } from "../constants/power-armour-history.mjs";
import { getShelterStatusForActor } from "../constants/weather-fx.mjs";
import {
  SYS, LIGHT, sceneState, terrorTier, applyNightOp, nightOp, nlFlags, openSentences, trophyStats,
  isNightLord, isCloaked, isServant, isNecrosmith, nlBlood, hasDarkSight, fearless, hasTalent, esc, eliteRes, eliteResList, resValue, setRes
} from "./core.mjs";

/** Пир Страха (Feast of Fear): при Ужасе сцены 6+ игнорирует штрафы Усталости. */
export function feastOfFearActive(actor) {
  return !!actor && terrorTier().t6 && hasTalent(actor, "Feast of Fear");
}

// ── Таланты: то, что укладывается в общий реестр механик ──────────────────
Object.assign(TALENT_MECH, {
  "Patient Stalker":  { test: [{ skill: ["survival", "awareness"], deg: 1, when: "шаг «Выследить» Охоты (+1 Успех к успешному)" }], reroll: "проваленный тест шага «Выследить»" },
  "Night Haunter's Mark": { test: [{ skill: ["intimidate"], note: "Создание Ужаса вдвое быстрее; Знак Ночи в бою — полное действие; 3+ Успеха действия Ужаса — ещё +1 Ужас." }] },
  "Judge and Executioner": { toggle: { label: "Судья и Палач: цель открытого Приговора (+2 Dmg, Крит +1)", fx: () => ({ dmg: 2, critBonus: 1, label: "Судья и Палач: +2 Dmg, Крит +1" }) } },
  "Feast of Fear":    { test: [{ char: ["t"], note: "Пир Страха: при Ужасе 6+ — без штрафов Усталости, +1 Рана в начале Хода (до половины максимума)." }] },
  "Surgical Strike":  { toggle: { melee: true, label: "Хирургический Удар: цель ниже половины Ран или с Крит. Эффектом (+2 Pen, с Атласом макс. +3)", fx: (actor, ctx) => {
    const atlas = ctx.isMelee && ctx.toggles?.includes("nl#fl-atlas") && hasElite(actor, "Свежеватель");
    const pen = atlas ? 1 : 2;
    return { pen, label: "Хирургический Удар +" + pen + " Pen" + (atlas ? " (с Атласом +3)" : "") };
  } } },
  "Raze and Ruin":    { toggle: { label: "Стереть в Пыль: цель — здание, укрепление или техника (+2 Pen, +1d5 урона по объектам)", fx: () => ({ pen: 2, bonusFormula: "1d5", label: "Стереть в Пыль +2 Pen, +1d5 по объектам" }) } },
  "Contempt for the Lesser": { test: [{ skill: ["intimidate"], mod: 10, when: "цель с Inf ниже вашего" }] },
  "Keep Them Breathing": { test: [{ skill: ["interrogate"], mod: 10, auto: true }] },
  "Shroud of Night":  { test: [{ skill: ["stealth"], mod: 20, when: "Покров Ночи активен (1 Тень)" }] },
  "Lord of Terror":   { test: [{ skill: ["intimidate"], note: "Пороги эффектов Ужаса для его Когтя на 1 ниже (2+, 5+, 8+)." }] }
});

// ── Окно теста ────────────────────────────────────────────────────────────
const POWER_SYS_ARMOR_TYPES = new Set(["power", "aspect", "drukhari"]);
const _nlItems = (actor) => {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (Array.isArray(actor.items.contents)) return actor.items.contents;
  return [...actor.items];
};
const _isActiveNlItem = (actor, i) => {
  if (!i) return false;
  if (i.type === "gear" || i.type === "tool") return isActiveGearOrTool(i);
  if (i.type !== "armorMod") return false;
  if (!i.system?.installedOn) return false;
  if (i.system.activatable && !i.system.active) return false;
  const hostArmor = actor.items?.get?.(i.system.installedOn)
    || _nlItems(actor).find(a => a.type === "armor" && (a.id === i.system.installedOn || a._id === i.system.installedOn));
  if (!hostArmor || !hostArmor.system?.equipped) return false;
  if (i.system.category === "powerSystem" && !POWER_SYS_ARMOR_TYPES.has(hostArmor.system?.armorType)) return false;
  if (isHelmetModSuppressed(hostArmor, i)) return false;
  return true;
};
const hasMod = (actor, re) => _nlItems(actor).some(i =>
  ["armorMod", "gear"].includes(i.type) && re.test(String(i.name || "")) && _isActiveNlItem(actor, i)
);
const hasStructuredBonusFor = (actor, re, skillKey) => {
  const want = String(skillKey || "").toLowerCase();
  if (!want) return false;
  return _nlItems(actor).some(i => {
    if (!["armorMod", "gear", "tool"].includes(i.type) || !re.test(String(i.name || "")) || !_isActiveNlItem(actor, i)) return false;
    const list = i.type === "armorMod" ? i.system?.effects?.skillBonuses : i.system?.bonuses;
    if (!Array.isArray(list) || !list.length) return false;
    return list.some(b => {
      const sk = b?.skill ?? b?.skillKey ?? "";
      if (Array.isArray(sk)) return sk.some(s => String(s || "").trim().toLowerCase() === want);
      return String(sk || "").trim().toLowerCase() === want;
    });
  });
};
TEST_MOD_PROVIDERS.push((actor, { skillKey, charKey }) => {
  const out = [];
  const light = LIGHT[sceneState().light] || LIGHT.normal;
  const f = nlFlags(actor);
  if (skillKey === "intimidate") {
    const tr = trophyStats(actor);
    if (tr.intimidate) out.push({ key: "nl#trophies", talent: "Трофеи", label: `Трофеи (${tr.worn}): гл. IV`, mod: tr.intimidate, auto: true });
    if (hasMod(actor, /Шлем Ужаса|Шлем Тсагуальсы/i) && !hasStructuredBonusFor(actor, /Шлем Ужаса|Шлем Тсагуальсы/i, "intimidate")) {
      out.push({ key: "nl#helm", talent: "Шлем Ужаса", label: "Шлем Ужаса", mod: 10, auto: true });
    }
    if (_nlItems(actor).some(i => i.type === "gear" && /Плащ из Кожи/i.test(String(i.name || "")) && _isActiveNlItem(actor, i))
        && !hasStructuredBonusFor(actor, /Плащ из Кожи/i, "intimidate")) {
      out.push({ key: "nl#cloak", talent: "Плащ из Кожи", label: "Плащ из Кожи", mod: 10, auto: true });
    }
    if (isServant(actor)) out.push({ key: "nl#marked-int", talent: "Отмеченный Ночью", label: "Отмеченный Ночью: против обычных смертных при открытой символике Легиона", mod: 10, auto: false });
    if (f.title)
      out.push({ key: "nl#title", talent: "Титул", label: `«${f.title}» — враг слышал о вас (Титул)`, mod: 0, note: "Раз за сцену: враг, слышавший о вас, проходит тест Страха +0." });
  }
  if (skillKey === "interrogate"
      && _nlItems(actor).some(i => /Пыточный Набор/i.test(String(i.name || "")) && (!["gear", "tool", "armorMod"].includes(i.type) || _isActiveNlItem(actor, i)))
      && !hasStructuredBonusFor(actor, /Пыточный Набор/i, "interrogate")) {
    out.push({ key: "nl#torture", talent: "Пыточный Набор", label: "Пыточный Набор", mod: 20, auto: true });
  }
  if ((skillKey === "command" || skillKey === "intimidate")
      && _nlItems(actor).some(i => /Обломок Короны Нокс/i.test(String(i.name || "")) && (!["gear", "tool", "armorMod"].includes(i.type) || _isActiveNlItem(actor, i)))
      && !hasStructuredBonusFor(actor, /Обломок Короны Нокс/i, skillKey)) {
    out.push({ key: "nl#crown", talent: "Обломок Короны Нокс", label: "Обломок Короны Нокс (с Повелителями Ночи)", mod: 10, auto: false });
  }
  if ((skillKey === "charm" || skillKey === "command") && isCloaked(actor) && !f.baptized)
    out.push({ key: "nl#unbaptized", talent: "Приёмный Сын", label: "Не крещён кровью: с сынами Нострамо", mod: -10, auto: false });
  if (skillKey === "charm" && isServant(actor))
    out.push({ key: "nl#marked-imp", talent: "Отмеченный Ночью", label: "Отмеченный Ночью: с имперцами", mod: -10, auto: false });
  if (hasElite(actor, "Отряд Ужаса")) {
    const r = eliteRes(actor, "Отряд Ужаса"), v = r ? resValue(actor, r) : 3;
    if (v <= 2 && (skillKey === "charm" || skillKey === "command"))
      out.push({ key: "nl#ts-low", talent: "Обречённый", label: "Испытательный Срок (0–2): с братьями", mod: -10, auto: false });
    if (v >= 7 && (skillKey === "intimidate" || skillKey === "interrogate"))
      out.push({ key: "nl#ts-hi", talent: "Нужный", label: "Испытательный Срок (7+)", mod: 10, auto: true });
  }
  if (hasElite(actor, "Свежеватель") && (skillKey === "charm" || skillKey === "command"))
    out.push({ key: "nl#flayer-scav", talent: "Падальщик", label: "Падальщик: с братьями Легиона", mod: -10, auto: false });
  if (hasElite(actor, "Колдун Нострамо") && (skillKey === "charm" || skillKey === "command"))
    out.push({ key: "nl#sorc-stranger", talent: "Чужой среди Братьев", label: "Чужой среди Братьев: с Повелителями Ночи", mod: -10, auto: false });
  if (hasElite(actor, "Контекар") && skillKey === "charm")
    out.push({ key: "nl#cont-blood", talent: "Кровь выше Крови", label: "Кровь выше Крови: с рядовыми легионерами и Приёмными Сынами", mod: -10, auto: false });
  // Гордыня Ночного Призрака (гл. V): Повелитель Ночи с Покровительством одного из 4 Богов
  const godPatron = String(actor.system?.patronGod || actor.system?.chaosGod || actor.system?.patron || "").toLowerCase();
  if (isNightLord(actor) && actor.system?.alignment === "heretic" && ["khorne", "nurgle", "tzeentch", "slaanesh"].includes(godPatron) && (skillKey === "charm" || skillKey === "command"))
    out.push({ key: "nl#pride-god", talent: "Гордыня Ночного Призрака", label: "Гордыня Ночного Призрака (слуга одного из Богов): с другими Повелителями Ночи", mod: -10, auto: false });
  // Некрокузнец: Фрейм, базовые трейты и бонусы Стадий II–V (Liber Noctis Revised, гл. VI)
  if (isNecrosmith(actor)) {
    const stg = Number(f.necroStage) || 0;
    const ib = Number(actor.system?.characteristics?.int?.bonus) || 0;
    if (["charm", "deceive", "commerce", "inquiry"].includes(skillKey))
      out.push({ key: "nl#necro-core-soc", talent: "Запечатанное Ядро", label: "Запечатанное Ядро: попытка сойти за человека/Астартес/Механикум", mod: 0, note: "Помехи на социальные тесты (кроме Запугивания), когда пытается скрыть природу некродермиса." });
    if (skillKey === "stealth")
      out.push({ key: "nl#necro-res", talent: "Сломанный Резонанс", label: `Сломанный Резонанс: ноосферное обнаружение некронами (${ib * 10} м)`, mod: 0, note: "Помехи на Stealth против Ноосферного обнаружения активных гробничных систем в I.b × 10 м (снимается Маскировкой сигнала Стадии 2)." });
    if (stg === 2 && (skillKey === "techUse" || skillKey === "forbiddenLore"))
      out.push({ key: "nl#necro-s2", talent: "Стадия II", label: "Идеал Энграммы (ст. 2): некронские системы (+1 Успех на длительных исследованиях)", mod: 10, auto: false });
    if (stg >= 3 && (skillKey === "trade" || skillKey === "techUse" || skillKey === "forbiddenLore"))
      out.push({ key: "nl#necro-s3", talent: "Стадия III", label: `Идеал Реконструкции (ст. ${stg}): крафт/исследования некронтеха (+2 Успеха, время ½; заменяет Стадию 2)`, mod: 20, auto: false });
    if (stg >= 4 && skillKey === "awareness")
      out.push({ key: "nl#necro-s4", talent: "Фазовое Зрение", label: "Фазовое Зрение (ст. IV): следы фазирования и пространственные аномалии", mod: 20, auto: false });
    if (stg >= 5 && (skillKey === "techUse" || skillKey === "trade"))
      out.push({ key: "nl#necro-s5", talent: "Наследие Династий", label: "Наследие Мёртвых Династий (ст. V): некронтех (не складывается со Стадией 3)", mod: 20, auto: false });
  }
  if (skillKey === "stealth") {
    if (hasMod(actor, /Силовая Броня Нострамо/i) && ["dim", "dark"].includes(light.key) && !hasStructuredBonusFor(actor, /Силовая Броня Нострамо/i, "stealth"))
      out.push({ key: "nl#armor", talent: "Броня Нострамо", label: `Силовая Броня Нострамо: ${light.label}`, mod: 10, auto: true });
    const v = f.vision;
    if (v?.roll === 2) out.push({ key: "nl#v2", talent: "Видение", label: "Видение «Город без света»", mod: 10, auto: true });
    if (v?.roll === 6 && !v.spent) out.push({ key: "nl#v6", talent: "Видение", label: "Видение «Ложный рассвет»: первый тест Stealth в сессии", mod: -10, auto: true });
  }
  // Оккулоб: зрение по свету сцены (корбук, стр. 490); освещённое укрытие снимает модификатор темноты.
  if (nlBlood(actor) && (skillKey === "awareness" || (!skillKey && charKey === "per")) && light.sight) {
    const shelter = getShelterStatusForActor(actor, canvas?.scene ?? game.scenes?.viewed);
    if (!shelter.suppressDarkness) {
      out.push({ key: "nl#occulobe", talent: "Оккулоб", label: `Оккулоб — тест зрения: ${light.label}`, mod: light.sight, auto: true });
    }
  }
  return out;
});

// ── Окно атаки ────────────────────────────────────────────────────────────
const targetActor = () => [...(game.user?.targets ?? [])][0]?.actor || null;
const targetToken = () => [...(game.user?.targets ?? [])][0] || null;
const cid = () => game.combat?.id || "-";
const sid = () => (canvas?.scene ?? game.scenes?.viewed)?.id || "-";
const activeCon = (actor) => {
  const s = actor?.getFlag?.(SYS, "nlCon") || {};
  return {
    ...s,
    inCombat: s.cid === cid(),
    inScene: s.sid === sid(),
    avengers: s.cid === cid() && Array.isArray(s.avengers) ? s.avengers : [],
    atlas: s.sid === sid() && Array.isArray(s.atlas) ? s.atlas : [],
    marks: s.sid === sid() && Array.isArray(s.marks) ? s.marks : [],
    ashes: s.sid === sid() && Array.isArray(s.ashes) ? s.ashes : []
  };
};

ATTACK_CTX_PROVIDERS.push((actor, weapon, { isMelee }, res) => {
  const light = LIGHT[sceneState().light] || LIGHT.normal;
  const tgt = targetActor(), tok = targetToken();
  if (tgt && ["dim","dark"].includes(light.key) && hasTalent(tgt, "Horned Silhouette") && !hasDarkSight(actor))
    res.hit.push({ key:"nl#horned", label:"Рогатый Силуэт", mod:-10, auto:true });
  const con = activeCon(actor);
  // Свет: без Dark Sight — штраф слабого света и тьмы (корбук, стр. 41); освещённое укрытие снимает штраф.
  const pen = isMelee ? light.melee : light.ranged;
  if (pen && !hasDarkSight(actor)) {
    const shelter = getShelterStatusForActor(actor, canvas?.scene ?? game.scenes?.viewed);
    if (shelter.suppressDarkness) {
      res.hit.push({ key: "nl#light-shelter", label: `Укрытие (${shelter.regionNames[0] || "помещение"}): свет внутри снимает штраф «${light.label}»`, mod: 0, auto: false });
    } else {
      res.hit.push({ key: "nl#light", label: `${light.label} (свет сцены)`, mod: pen, auto: true });
    }
  }
  // Культура «Тактика Террора»: +10 по целям под Запугиванием, Шоком, Паникой, Подавлением.
  const gs = actor.system?.geneSeed || {};
  if ((gs.cultureLegion || gs.legion) === "VIII") {
    const c = tgt?.system?.conditions || {};
    const auto = !!(c.pinned || c.stunned) && (!tgt || !fearless(tgt));
    res.hit.push({ key: "nl#culture", label: auto ? `Тактика Террора: цель ${c.pinned ? "Подавлена" : "Оглушена"}` : "Тактика Террора: цель Запугана / в Шоке / в Панике / Подавлена", mod: 10, auto });
  }
  // Глаза Охотника: тьма и полутьма, цель без Dark Sight.
  if (hasTalent(actor, "Eyes of the Hunter") && ["dim", "dark"].includes(light.key))
    res.hit.push({ key: "nl#eyes", label: "Глаза Охотника: цель без Dark Sight", mod: 10, auto: !!tgt && !hasDarkSight(tgt) });
  // Приговор: +10 по цели открытого Приговора (гл. IV).
  for (const s of openSentences(actor)) {
    const match = tgt && ((s.actorUuid && s.actorUuid === tgt.uuid) || (s.tokenUuid && s.tokenUuid === tok?.document?.uuid) || (!s.actorUuid && s.target && s.target === tgt.name));
    if (match || !tgt) res.hit.push({ key: `nl#sent#${s.id}`, label: `Приговор: ${s.target}`, mod: 10, auto: !!match });
  }
  // Узы Когтя (архетип «Брат Когтя»).
  if (actor.items?.some(i => i.type === "trait" && /^Узы Когтя/.test(i.name)))
    res.hit.push({ key: "nl#claw", label: "Узы Когтя: брат уже атаковал цель в этот Раунд", mod: 10, auto: false });
  // Список Обречённых (Ночной Охотник): +10 к попаданию и +2 Dmg из укрытия/темноты.
  if (actor.items?.some(i => i.type === "trait" && /^Список Обречённых/.test(i.name))) {
    res.hit.push({ key: "nl#doomed", label: "Список Обречённых: названная цель, из укрытия/темноты", mod: 10, auto: false });
    res.toggles.push({ key: "nl#doomedDmg", label: "Список Обречённых: +2 Dmg (названная цель, из укрытия/темноты)" });
  }
  // ── Элитные консоли Liber Noctis (гл. VI) ────────────────────────────────
  // 1. Повелитель Когтя: Добыча (+20 в 1-м Раунде) + Первый Клинок (+Inf.b Pen, +1d10 по Добыче под действием Страха)
  const claw = actor.getFlag?.(SYS, "nlClaw");
  if (hasElite(actor, "Повелитель Когтя") && claw?.cid === cid() && claw.prey && !claw.fell) {
    const isPrey = tgt && (claw.prey.uuid ? claw.prey.uuid === tok?.document?.uuid : claw.prey.name === tgt.name);
    if ((game.combat?.round ?? 1) <= 1)
      res.hit.push({ key: "nl#claw-r1", label: `Добыча (${claw.prey.name}): 1-й Раунд`, mod: 20, auto: !!isPrey });
    if (isMelee) {
      const infB = Number(actor.system?.characteristics?.inf?.bonus) || 0;
      res.toggles.push({ key: "nl#first-blade", label: `Первый Клинок по Добыче (${claw.prey.name}): +${infB} Pen` });
      res.toggles.push({ key: "nl#first-blade-fear", label: "Первый Клинок: Добыча под действием Страха (+1d10 урона)" });
    }
  }
  // 2. Атраментар: Обидчики (+10 к попаданию)
  if (hasElite(actor, "Атраментар") && con.avengers.length) {
    const match = tok && con.avengers.some(o => o.uuid ? o.uuid === tok.document?.uuid : o.name === tgt?.name);
    if (match || !tgt) res.hit.push({ key: "nl#at-av", label: "Клятва Первой Роты: Обидчик Подопечного", mod: 10, auto: !!match });
  }
  // 3. Крылатый Ужас: Пике (+10 к атаке и +1d10 Talon Dive)
  if (isMelee && hasElite(actor, "Крылатый Ужас") && con.inCombat && con.diveReady === `${cid()}:${game.combat?.round ?? 0}`) {
    res.hit.push({ key: "nl#wt-dive", label: "Пике с Высоты", mod: 10, auto: true, rof: ["charge"] });
    if (hasTalent(actor, "Talon Dive"))
      res.toggles.push({ key: "nl#wt-talon", label: "Пике Когтей: +1d10 урона первого попадания" });
  }
  // 4. Свежеватель: Анатомия Боли (−10 штраф Избирательной; +1 Крит рукопашной Избирательной) + Атлас Плоти (+2 Pen, +1 Крит в ближнем бою, макс. +2 Крит)
  if (hasElite(actor, "Свежеватель")) {
    const hasAnat = actor.items?.some(i => i.type === "trait" && /^Анатомия Боли/i.test(i.name));
    if (hasAnat) {
      res.aimReduce += 10;
      if (isMelee) res.toggles.push({ key: "nl#fl-anat", label: "Анатомия Боли: рукопашная Избирательная атака (+1 Крит)" });
    }
    if (isMelee && con.atlas.length) {
      const kind = tgt?.name?.replace(/\s*\(.*\)\s*$/, "").replace(/\s+\d+$/, "") || "";
      const hitKind = kind && con.atlas.some(k => k.toLowerCase() === kind.toLowerCase());
      res.toggles.push({ key: "nl#fl-atlas", label: `Атлас Плоти${hitKind ? ` (${kind})` : ""}: рукопашная +2 Pen, +1 Крит (с Избирательной макс. +2)` });
    }
  }
  // 5. Контекар: 3+ Пепла (+10), Чужая Слабость (+15), Знатный Вызов (+10 WS)
  if (hasElite(actor, "Контекар")) {
    if (con.ashes.length >= 3)
      res.hit.push({ key: "nl#co-ash3", label: `Гнев знати (Летопись Пепла: ${con.ashes.length})`, mod: 10, auto: true });
    const rNow = game.combat?.round ?? 0;
    if (con.inCombat && (con.weak === `${cid()}:${rNow}` || con.weak === `${cid()}:${rNow - 1}`))
      res.hit.push({ key: "nl#co-weak", label: "Чужая Слабость", mod: 15, auto: true });
    if (con.inCombat && con.challenge && isMelee) {
      const m = tgt && tgt.name === con.challenge;
      res.hit.push({ key: "nl#co-duel", label: `Знатный Вызов: ${con.challenge}`, mod: 10, auto: !!m });
    }
  }
  // 6. Отряд Ужаса: Ремесло Палача и Maimer (только рукопашные атаки!)
  if (hasElite(actor, "Отряд Ужаса") && isMelee) {
    res.toggles.push({ key: "nl#ts-craft", label: "Ремесло Палача (1/Раунд): цель Беспомощна/Оглушена/Схвачена/Подавлена (+1d5 урон, Crippling 2)" });
    if (hasTalent(actor, "Maimer"))
      res.toggles.push({ key: "nl#ts-maimer", label: "Maimer: цель Врасплох/Оглушена/Подавлена/провалила Страх (+1 Крит)" });
  }
});

// ── Бросок атаки: урон, Pen, Крит и свойства от Liber Noctis ──────────────
ROLL_FX_PROVIDERS.push((ctx) => {
  const { actor, isMelee, toggles = [] } = ctx;
  if (!actor || actor.type !== "character") return null;
  const out = [];
  if (toggles.includes("nl#doomedDmg")) out.push({ dmg: 2, label: "Список Обречённых: +2 Dmg" });
  if (toggles.includes("nl#first-blade")) {
    const infB = Number(actor.system?.characteristics?.inf?.bonus) || 0;
    out.push({ pen: infB, label: `Первый Клинок: +${infB} Pen` });
  }
  if (toggles.includes("nl#first-blade-fear")) out.push({ bonusFormula: "1d10", label: "Первый Клинок (Добыча в Страхе): +1d10 урона" });
  if (isMelee && ctx.rofMode === "charge" && toggles.includes("nl#wt-talon") &&
      hasElite(actor, "Крылатый Ужас") && hasTalent(actor, "Talon Dive") &&
      activeCon(actor).diveReady === `${cid()}:${game.combat?.round ?? 0}`) {
    out.push({ firstHitDice: 1, label: "Пике Когтей: +1d10 урона первого попадания" });
  }
  if (hasElite(actor, "Свежеватель") && isMelee) {
    const hasAnat = actor.items?.some(i => i.type === "trait" && /^Анатомия Боли/i.test(i.name));
    const anatActive = hasAnat && (ctx.calledShot || ctx.aimTarget?.value || toggles.includes("nl#fl-anat"));
    const atlasActive = toggles.includes("nl#fl-atlas");
    if (anatActive && atlasActive) {
      out.push({ pen: 2, critBonus: 2, label: "Анатомия Боли + Атлас Плоти: +2 Pen, +2 Крит (макс.)" });
    } else if (atlasActive) {
      out.push({ pen: 2, critBonus: 1, label: "Атлас Плоти: +2 Pen, +1 Крит" });
    } else if (anatActive) {
      out.push({ critBonus: 1, label: "Анатомия Боли (Избирательная): +1 Крит" });
    }
  }
  if (isMelee && toggles.includes("nl#ts-craft")) out.push({ bonusFormula: "1d5", props: [{ key: "crippling", rating: 2 }], label: "Ремесло Палача: +1d5 урона, Crippling (2)" });
  if (isMelee && toggles.includes("nl#ts-maimer")) out.push({ critBonus: 1, label: "Maimer: +1 Крит" });
  return out;
});

// ── Психосилы: Колдун Нострамо (Колдовство Тьмы + Метка Кошмара) ──────────
PSY_FX_PROVIDERS.push((actor, power, fx) => {
  if (!actor || !hasElite(actor, "Колдун Нострамо")) return;
  const light = sceneState().light;
  const darkMod = (light === "dark" || light === "dim") ? 5 : light === "bright" ? -5 : 0;
  if (darkMod) {
    fx.testMod += darkMod;
    fx.notes.push(`Колдовство Тьмы (${LIGHT[light]?.label || light}): ${darkMod > 0 ? "+5" : "−5"}`);
  }
  const con = activeCon(actor);
  const tok = targetToken(), tgt = targetActor();
  if (tok && con.marks.some(m => m.uuid ? m.uuid === tok.document?.uuid : m.name === tgt?.name)) {
    fx.testMod += 5;
    fx.notes.push("Метка Кошмара на цели: +5 к психотесту");
  }
});

/** Модификаторы теста Страха от Ужаса сцены, Охоты и снаряжения Ночи — для sanity._rollFear. */
export function nightFearMods(actor) {
  if (!canvas?.scene) return [];
  const out = [];
  // Личные бонусы защищающегося (работают даже для Повелителей Ночи / слуг)
  if (hasElite(actor, "Отряд Ужаса"))
    out.push({ key: "ts-fear", label: "Отсроченная Казнь (Отряд Ужаса)", mod: 20, auto: true });
  const hasEquippedRedGauntlets = _nlItems(actor).some(i => {
    if (!/Красные Латные Перчатки/i.test(String(i?.name || ""))) return false;
    if (i.type === "gear" || i.type === "tool" || i.type === "armorMod") return _isActiveNlItem(actor, i);
    if (i.type === "armor") return i.system?.equipped === true;
    const s = i.system || {};
    return s.equipped !== false && s.worn !== false;
  });
  if (hasEquippedRedGauntlets)
    out.push({ key: "red-gaunt", label: "Красные Латные Перчатки", mod: 10, auto: true });
  if (isServant(actor))
    out.push({ key: "nl-serv-fear", label: "Отмеченный Ночью: против Повелителей Ночи", mod: 10, auto: false });

  if (isNightLord(actor) || fearless(actor)) return out;
  const st = terrorTier();
  if (st.t3) out.push({ key: "t3", label: `Ужас сцены ${st.t}: против Повелителей Ночи`, mod: -10, auto: true });
  // Активная Кровавая Ладонь на сцене
  const hasHand = [...(canvas.scene.tokens ?? [])].some(t => {
    const con = t.actor?.getFlag?.(SYS, "nlCon");
    return con?.sid === canvas.scene.id && Number(con.hand) > 0;
  });
  if (hasHand) out.push({ key: "blood-hand", label: "Кровавая Ладонь на сцене: против Повелителей Ночи", mod: -10, auto: false });
  if (st.t) out.push({ key: "hunt", label: `Охота, шаг «Загнать»: −5 × Ужас ${st.t} (всего не больше −30 с Ужасом 3+)`, mod: -Math.min(st.t3 ? 20 : 30, 5 * st.t), auto: false });
  const seenNl = new Set();
  const nlCandidates = [];
  const pushNl = (cand) => {
    if (!cand || !isNightLord(cand)) return;
    const k = cand.uuid || cand.id;
    if (k && seenNl.has(k)) return;
    if (k) seenNl.add(k);
    nlCandidates.push(cand);
  };
  for (const t of canvas.scene.tokens ?? []) pushNl(t?.actor);
  for (const a of game.actors?.contents ?? []) pushNl(a);
  const tokUuid = actor.token?.uuid || "";
  for (const a of nlCandidates) {
    const hit = openSentences(a).find(s =>
      (s.actorUuid && s.actorUuid === actor.uuid)
      || (s.tokenUuid && tokUuid && s.tokenUuid === tokUuid)
      || (!s.actorUuid && !s.tokenUuid && s.target === actor.name)
    );
    if (hit) { out.push({ key: "sent", label: `Приговор от ${a.name}: −10 к Страху перед Повелителями Ночи`, mod: -10, auto: true }); break; }
  }
  return out;
}

// ── GM-релей и хуки ───────────────────────────────────────────────────────
let _registered = false;

/** Общая чат-карточка «Ночь». */
export function nightCard(title, body, extra = "") {
  return `<div class="wh-nl-card"><header>${gi("moon")}<b>${esc(title)}</b></header><div class="body">${body}</div>${extra}</div>`;
}

export function registerNightLordsHooks() {
  if (_registered || typeof Hooks === "undefined") return;
  _registered = true;

  Hooks.once("ready", () => {
    installGmRelay();
    registerGmRequestHandler("nightOp", async (msg, requester) => {
      if (!requester) return;
      const scene = game.scenes.get(msg?.sceneId);
      const actorCandidates = [...(game.actors?.contents ?? [])];
      if (scene?.tokens) {
        for (const tok of scene.tokens) {
          if (tok?.actor && !actorCandidates.includes(tok.actor)) actorCandidates.push(tok.actor);
        }
      }
      // Поддержка UUID в keepSorcererId при проверке прав владельца в validateNightOp
      const keepRef = typeof msg?.op?.keepSorcererId === "string" ? msg.op.keepSorcererId : "";
      if (keepRef && keepRef.includes(".")) {
        const sorc = resolveActor({ uuid: keepRef });
        if (sorc) {
          actorCandidates.push({
            id: keepRef,
            uuid: sorc.uuid,
            type: sorc.type,
            ownership: sorc.ownership,
            system: sorc.system,
            items: sorc.items,
            testUserPermission: (...args) => sorc.testUserPermission?.(...args)
          });
        }
      }
      const check = validateNightOp({ ...msg, userId: requester.id }, {
        users: game.users,
        scene,
        actors: actorCandidates,
        isNightUserFn: (a) => a?.type === "character" && (isNightLord(a)
          || isNecrosmith(a)
          || a.items?.some(i => i.type === "trait" && /Отмеченн(ый|ая) Ночью|^Вестник Ночи/i.test(i.name)))
      });
      if (!check.ok) {
        console.warn(`warhammer-dbc | nightOp отклонён: ${check.reason}`, msg);
        return;
      }
      const by = check.requester?.name || "?";
      await applyNightOp(scene, { ...check.op, by });
    });
    registerGmRequestHandler("nlChatBtnDone", async (payload, requester) => {
      if (!requester || typeof payload?.msgId !== "string" || typeof payload?.btnKey !== "string") return;
      const m = game.messages?.get(payload.msgId);
      if (!m || !/data-nl-terror/i.test(m.content || "")) return;
      const key = payload.btnKey.slice(0, 80);
      const cur = m.getFlag?.(SYS, "nlTerrorDone") || {};
      if (!cur[key]) await m.setFlag(SYS, "nlTerrorDone", { ...cur, [key]: true });
    });
    import("./widget.mjs").then(m => { m.refreshNightWidget(); m.refreshFearHud(); });
  });

  Hooks.on("canvasReady", () => import("./widget.mjs").then(m => { m.refreshNightWidget(); m.refreshFearHud(); }));
  Hooks.on("canvasTearDown", () => import("./widget.mjs").then(m => m.refreshFearHud()));
  Hooks.on("updateScene", (scene, diff) => {
    if (!foundry.utils.hasProperty(diff, `flags.${SYS}.night`)) return;
    if (scene.id === canvas?.scene?.id) import("./widget.mjs").then(m => { m.refreshNightWidget(); m.refreshFearHud(); });
    import("./tab.mjs").then(m => m.refreshNightTabs());
    try { Hooks.callAll("warhammerDbc.sceneNexusRefresh"); } catch { /* ignore */ }
  });

  // Атака Повелителя Ночи в бою — Ужас в этом Раунде не гаснет.
  Hooks.on("createChatMessage", (msg) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const atk = msg.getFlag(SYS, "attack");
    if (!atk) return;
    const actor = resolveActor({ uuid: atk.actorUuid || atk.tokenUuid, id: atk.actorId });
    if (atk.rofMode === "charge" && atk.charKey === "ws" &&
        activeCon(actor).diveReady === `${cid()}:${game.combat?.round ?? 0}`) {
      void actor.setFlag(SYS, "nlCon.diveReady", "");
    }
    if (!game.combat?.started || !isNightLord(actor)) return;
    const st = sceneState(game.combat.scene || canvas.scene);
    if (!st.acted) applyNightOp(game.combat.scene || canvas.scene, { acted: true });
  });

  // Новый Раунд: распад Ужаса; начало Хода Орды: дезертиры при Ужасе 6+.
  Hooks.on("updateCombat", async (combat, diff) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const scene = combat.scene || canvas.scene; if (!scene) return;
    const prevRound = combat.previous?.round ?? 0;
    const prevTurn  = combat.previous?.turn ?? -1;
    const curRound  = combat.round ?? 0;
    const curTurn   = combat.turn ?? -1;
    const movedForward = (curRound > prevRound) || (curRound === prevRound && curTurn > prevTurn);
    const st = sceneState(scene);
    if ("round" in diff && diff.round > 1 && curRound > prevRound) {
      if (!st.acted && st.terror > 0) {
        const res = await applyNightOp(scene, { terror: -1, round: diff.round, reason: "Раунд без нового ужаса: Ужас гаснет" });
        if (res && res.after < res.before) {
          ChatMessage.create({ content: nightCard("Ужас гаснет", `Ни один Повелитель Ночи не атаковал и не создал нового ужаса. Ужас сцены: <b>${res.after}</b>.`) });
        }
      } else await applyNightOp(scene, { round: diff.round });
    }
    if (!movedForward || !("turn" in diff || "round" in diff)) return;
    // Начало боя: Повелители Когтя получают полный запас Приказов (гл. VI).
    if (diff.round === 1 && (combat.previous?.round ?? 0) < 1) {
      for (const c of combat.combatants) {
        for (const r of eliteResList(c.actor)) {
          if (r?.combat) await setRes(c.actor, r, r.max(c.actor));
        }
        // Повелитель Когтя: новая Добыча, отметки Первого Клинка и лимиты — с нуля.
        if (hasElite(c.actor, "Повелитель Когтя")) await import("./claw-lord.mjs").then(m => m.resetClaw(c.actor));
      }
    }
    const a = combat.combatant?.actor; if (!a) return;
    // Колдун Нострамо: Тени копятся в начале его Хода во тьме и сгорают на Ярком свете.
    const er = eliteResList(a).find(r => r.dark);
    if (er?.dark) {
      const light = sceneState(scene).light, cur = resValue(a, er);
      if (light === "bright" && cur) await setRes(a, er, 0);
      else if (light === "dark") await setRes(a, er, cur + (hasTalent(a, "Light Eater") ? 2 : 1));
    }
    const tier = terrorTier(scene);
    // Начало Хода Орды при Ужасе 6+: дезертиры.
    if (a.type === "horde" && tier.t6 && !fearless(a) && !isNightLord(a)) {
      const r = await new Roll("1d5").evaluate();
      const mag = Number(a.system?.magnitude?.value) || 0;
      await a.update({ "system.magnitude.value": Math.max(0, mag - r.total) });
      ChatMessage.create({ rolls: [r], content: nightCard("Дезертиры", `Ужас сцены ${tier.t}: Орда <b>${esc(a.name)}</b> в начале Хода теряет <b>${r.total}</b> Магнитуды (${mag} → ${Math.max(0, mag - r.total)}). Комиссар? — правило «Комиссарская пуля» (гл. X).`) });
    }
    // Пир Страха: при Ужасе 6+ в начале своего Хода +1 Рана (сначала снимая Критические Раны), но не выше половины максимума.
    if (tier.t6 && hasTalent(a, "Feast of Fear")) {
      const w = a.system?.wounds || {}, cur = Number(w.value) || 0, half = Math.floor((Number(w.max) || 0) / 2);
      const crit = Math.max(0, Number(w.critical) || 0);
      if (crit > 0 || cur < half) {
        const critHeal = Math.min(crit, 1);
        const rem = 1 - critHeal;
        const nextCrit = crit - critHeal;
        const nextVal = Math.min(half, cur + rem);
        const upd = {};
        if (nextCrit !== crit) upd["system.wounds.critical"] = nextCrit;
        if (nextVal !== cur) upd["system.wounds.value"] = nextVal;
        if (Object.keys(upd).length) {
          await a.update(upd);
          const detail = critHeal > 0
            ? `Крит ${crit} → ${nextCrit}`
            : `Раны ${cur} → ${nextVal}`;
          ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: a }), content: nightCard("Пир Страха", `${esc(a.name)} пьёт ужас сцены: <b>+1 лечение</b> (${detail}).`) });
        }
      }
    }
  });

  // Кнопки в карточках «Ночь».
  Hooks.on("renderChatMessageHTML", (msg, html) => {
    const usedMap = msg.getFlag?.(SYS, "nlTerrorDone") || {};
    const sceneUsed = sceneState().used || [];
    const btns = [...(html.querySelectorAll?.("[data-nl-terror]") ?? [])];
    btns.forEach((b, idx) => {
      const btnKey = b.dataset.used || `btn${idx}`;
      if (usedMap[btnKey] || (b.dataset.used && sceneUsed.includes(b.dataset.used))) {
        b.disabled = true;
        b.classList.add("done");
        return;
      }
      b.addEventListener("click", async (ev) => {
        ev.preventDefault();
        if (b.disabled) return;
        b.disabled = true;
        const d = Number(b.dataset.nlTerror) || 0;
        const ok = await nightOp({ terror: d, reason: b.dataset.reason || "Карточка чата", used: b.dataset.used || undefined });
        if (!ok) { b.disabled = false; return; }
        b.classList.add("done");
        if (msg.isOwner || game.user.isGM) {
          const liveMsg = game.messages?.get?.(msg.id) ?? msg;
          const freshUsedMap = liveMsg.getFlag?.(SYS, "nlTerrorDone") || {};
          await liveMsg.setFlag(SYS, "nlTerrorDone", { ...freshUsedMap, [btnKey]: true }).catch(() => {});
        } else {
          await sendGmRequest("nlChatBtnDone", { msgId: msg.id, btnKey }).catch(() => {});
        }
      });
    });
  });

  // Панель «Ночь — Ужас сцены» открывается прямо из «Ауспекса мира» (KPI «Ужас / Свет»),
  // без отдельной кнопки на левой панели инструментов Foundry.
}
registerNightLordsHooks();

export { nightOp };
