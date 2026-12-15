// module/loyalists/fate.mjs
// ════════════════════════════════════════════════════════════════════════
//  Книга Трона, гл. I «Служение Трону»: смерть и спасение лоялиста,
//  Прегрешения против Добродетели/Веры и Знамения.
// ════════════════════════════════════════════════════════════════════════
import { loyalVirtueByKey } from "../constants/imperial-faith.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { ipCard, VIRTUE_MIRROR, SYS, sameActorRef } from "./shared.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { packIndex } from "../helpers/pack-cache.mjs";
import { sendGmRequest, registerGmRequestHandler } from "../helpers/socket-auth.mjs";

const DialogV2 = () => foundry.applications.api.DialogV2;
const infBase = (a) => Number(a.system.characteristics?.inf?.base) || 0;
const meta = (a) => { const v = loyalVirtueByKey(a.system.virtue) || loyalVirtueByKey("faith"); return { gc: v.color, gc2: v.gc2, sigil: v.sigil }; };
const post = (actor, title, lines, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }), content: ipCard(meta(actor), title, lines), rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined
}, chatMode()));

/** Знамения Добродетелей (Книга Трона Revised, гл. I, стр. 7). У Веры Знамения нет — её дар Чудеса. */
export const OMENS = {
  valour:     { name: "Знамение Доблести", un: [["s", 2]], talents: [["Frenzy", ""], ["Resistance", "Psychic Powers"]],
    text: "Unnatural S (+2), Таланты Frenzy и Resistance (Psychic Powers). Может впадать в Ярость за свободное действие, не получает штрафов от трудного ландшафта из тел/крови/обломков боя и получает +10 к тестам на выход из Ярости только после завершения боя (в бою — W+0)." },
  insight:    { name: "Знамение Прозрения", un: [["wp", 2]], talents: [["Paranoia", ""], ["Infused Knowledge", ""]], psyAltTalent: ["Warp Sense", ""],
    text: "Unnatural W (+2), Таланты Paranoia и Infused Knowledge (или Warp Sense для псайкера). Встречные тесты Scrutiny и Psyniscience получают Преимущество; тесты Deceive против носителя получают −10." },
  fortitude:  { name: "Знамение Стойкости", un: [["t", 2]], talents: [["True Grit", ""], ["Die Hard", ""]],
    text: "Unnatural T (+2), Таланты True Grit и Die Hard. Иммунитет к обычным (не варповым) болезням и +20 к тестам против варп-болезней, ядов и Усталости. Пока Раны выше −5, игнорирует Оглушение и Кровотечение, а порог потери сознания от Усталости увеличен на +T.b." },
  perfection: { name: "Знамение Чистоты", un: [["ag", 2]], alt: [["fel", 2]], talents: [["Heightened Senses", "Sight, Hearing"], ["Resistance", "Poisons"]],
    text: "Unnatural A (+2) или Unnatural F (+2) — по решению ГМа, Таланты Heightened Senses (Sight, Hearing) и Resistance (Poisons). Иммунитет к пыткам (без вынужденных признаний и урона W; физический урон в Раны сохраняется) и +20 против Индоктринации и контроля разума." }
};

// ── Смерть и спасение (стр. 10–11, 198) ──────────────────────────────────
async function salvation(actor, { label, infDie, infBase: add, insDie, blockSaint = false }) {
  if (blockSaint && (Number(actor.system.sainthood) || 0) >= 3)
    return ui.notifications.warn("Живой Святой не использует Божественную Защиту — он Неугасим (гл. VII), но может применить Чудесное Спасение.");
  const saintBlood = actor.system.subrace === "saintBlood"
    || actor.items.some(i => i.type === "trait" && /Saint Blood|Кровь Святого/i.test(i.name));
  const ok = await DialogV2().confirm({
    window: { title: label, icon: "fa-solid fa-dove" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> должен умереть. ${label}: навсегда −(${infDie}+${add}) Влияния и +${insDie} Безумия (вместо Порчи). Эффект, вызвавший смерть, игнорируется.</p>
      ${saintBlood ? "<p><b>Кровь Святого:</b> кубики потерянного Влияния и Безумия бросаются дважды, выбирается меньшее значение.</p>" : ""}
      <p>Если Влияние опустится до 0 — спасение не сработает. Если Безумие достигнет 100 — немедленный Слом (при этом «Последний бой» не даёт Мученичества).</p>`
  });
  if (!ok) return;
  let ri = await new Roll(`${infDie}+${add}`).evaluate(), rs = await new Roll(insDie).evaluate();
  const rolls = [ri, rs];
  let sbNote = "";
  if (saintBlood) {
    const ri2 = await new Roll(`${infDie}+${add}`).evaluate(), rs2 = await new Roll(insDie).evaluate();
    rolls.push(ri2, rs2);
    const i1 = ri.total, i2 = ri2.total, s1 = rs.total, s2 = rs2.total;
    if (i2 < i1) ri = ri2;
    if (s2 < s1) rs = rs2;
    sbNote = `Кровь Святого: Влияние min(${i1}, ${i2}) = <b>${ri.total}</b>; Безумие min(${s1}, ${s2}) = <b>${rs.total}</b>. Спасение сопровождается малым чудом.`;
  }
  const before = infBase(actor), after = Math.max(0, before - ri.total);
  const ins = (Number(actor.system.insanity?.value) || 0) + rs.total;
  await actor.update({ "system.characteristics.inf.base": after, "system.insanity.value": ins }, { whSalvationIns: true });
  const failed = after <= 0;
  await post(actor, `${failed ? gi("skull-crossed-bones") : gi("sparkles")} ${label} — ${esc(actor.name)}`, [
    `Влияние навсегда: <b>−${ri.total}</b> (${before} → ${after}). Безумие: <b>+${rs.total}</b> (всего ${ins}).`,
    sbNote,
    ins >= 100 ? "<b>Безумие достигло 100 (Слом)!</b> «Последний бой» при Сломe от спасения НЕ активирует Мученичество." : "",
    failed ? "<b>Влияние иссякло — чуда не случилось.</b> Персонаж умирает, а Империум забывает его имя."
      : "Эффект, вызвавший смерть, проигнорирован. О спасённом начинают шептаться."
  ].filter(Boolean), rolls);
}
export const miraculousEscape = (actor) => salvation(actor, { label: "Чудесное Спасение", infDie: "1d10", infBase: 10, insDie: "1d10", blockSaint: false });
export const divineProtection = (actor) => salvation(actor, { label: "Божественная Защита", infDie: "1d5", infBase: 5, insDie: "1d5", blockSaint: true });

/** Сжигание Очка Судьбы (стр. 9): −(1d5+5) Влияния навсегда или −1 макс. Судьбы с согласия ГМа. Очки Веры не сжигаются. */
export async function burnFate(actor) {
  if (actor.system.conditions?.nullField) return ui.notifications.warn("В нуль-поле или ауре Парии нельзя тратить и сжигать Очки Судьбы.");
  const mode = await DialogV2().wait({
    window: { title: "Сжигание Очка Судьбы", icon: "fa-solid fa-fire" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> сжигает Очко Судьбы ради особого правила (Очки Веры сжигать нельзя). Выберите цену (Книга Трона Revised, стр. 9):</p>`,
    buttons: [
      { action: "inf", label: "−(1d5+5) Влияния навсегда", default: true },
      { action: "max", label: "−1 макс. Очков Судьбы (с согласия ГМа)" }
    ]
  });
  if (!mode) return;
  if (mode === "inf") {
    const r = await new Roll("1d5+5").evaluate();
    const before = infBase(actor), after = Math.max(0, before - r.total);
    await actor.update({ "system.characteristics.inf.base": after });
    const failed = after <= 0;
    await post(actor, `${gi("flame")} Сжигание Очка Судьбы — ${esc(actor.name)}`, [
      `Влияние навсегда: <b>−${r.total}</b> (${before} → ${after}).`,
      failed ? "<b>Влияние упало до 0 — эффект сжигания не срабатывает!</b>" : "Эффект сжигания Очка Судьбы вступил в силу."
    ], [r]);
  } else {
    const curMax = Number(actor.system.fate?.max) || 0;
    if (curMax <= 0) return ui.notifications.warn("Максимум Очков Судьбы уже равен 0.");
    const curBurned = Math.max(0, Number(actor.system.fate?.burned) || 0);
    const curVal = Number(actor.system.fate?.value) || 0;
    const nextMax = Math.max(0, curMax - 1);
    const nextVal = Math.min(nextMax, Math.max(0, curVal - 1));
    await actor.update({ "system.fate.burned": curBurned + 1, "system.fate.value": nextVal });
    await post(actor, `${gi("flame")} Сжигание Очка Судьбы — ${esc(actor.name)}`, [
      `С согласия ГМа максимум Очков Судьбы уменьшен на 1 навсегда (${curMax} → ${nextMax}).`
    ]);
  }
}

/** Мученичество (стр. 11): требует Inf 10+ и отказа от всех способов выжить; союзники восстанавливают 1d5 Очков Судьбы (не более 1/сцену). */
export async function martyrdom(actor) {
  const infTotal = Number(actor.system.characteristics?.inf?.total ?? actor.system.characteristics?.inf?.base) || 0;
  if (infTotal < 10) return ui.notifications.warn(`Мученичество требует Влияния не ниже 10 (сейчас ${infTotal}).`);
  const scene = canvas?.scene ?? game.scenes?.viewed;
  const sceneId = scene?.id || "no-scene";
  const allies = [];
  const seenAllies = new Set();
  for (const t of scene?.tokens ?? []) {
    const a = t.actor;
    if (!a || sameActorRef(a, actor) || a.type !== "character" || a.system.alignment !== "loyalist") continue;
    if (t.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY && !a.hasPlayerOwner) continue;
    const key = a.uuid || a.id;
    if (seenAllies.has(key)) continue;
    seenAllies.add(key);
    allies.push(a);
  }
  const eligible = allies.filter(a => a.getFlag?.(SYS, "martyrScene") !== sceneId);
  const martyrGift = actor.items.some(i => i.type === "talent" && /Martyr'?s Gift|Дар Мученика/i.test(i.name));
  const ok = await DialogV2().confirm({
    window: { title: "Мученичество", icon: "fa-solid fa-dove" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> (Inf ${infTotal}) сознательно принимает смерть ради долга, отказавшись от всех способов спастись (включая Анабиоз и Неумирающего).</p>
      <p>Союзники-лоялисты, видевшие гибель (не чаще 1 раза за сцену на союзника), восстановят <b>1d5 потраченных Очков Судьбы</b> (до максимума${martyrGift ? " +1 сверх максимума — Дар Мученика" : ""}; Очки Веры не восстанавливаются) и до конца боя получат +10 против Страха, Шока и Подавления.</p>
      <p>На сцене (доступно): ${eligible.length ? eligible.map(a => `<b>${esc(a.name)}</b>`).join(", ") : "<i>нет доступных союзников-лоялистов</i>"}.</p>`
  });
  if (!ok) return;
  const combat = game.combat?.id || "";
  const rolls = [];
  const applied = [];
  const gmPending = [];
  for (const a of eligible) {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    const cur = Number(a.system.fate?.value) || 0;
    const max = Number(a.system.fate?.max) || 0;
    const cap = martyrGift ? max + 1 : max;
    const next = Math.min(cap, cur + r.total);
    if (a.isOwner) {
      await a.update({
        "system.fate.value": next,
        [`flags.${SYS}.martyrInspired`]: combat || "scene",
        [`flags.${SYS}.martyrScene`]: sceneId
      });
      applied.push(`<b>${esc(a.name)}</b> (+${r.total} → ${next}/${cap})`);
    } else {
      gmPending.push({ actorUuid: a.uuid, name: a.name, rolled: r.total, next, cap });
    }
  }
  let relayed = false;
  if (gmPending.length) {
    const nonce = typeof foundry?.utils?.randomID === "function"
      ? foundry.utils.randomID(12)
      : Math.random().toString(36).slice(2, 14);
    const combatScope = combat || "scene";
    const round = game.combat?.started && Number.isFinite(Number(game.combat.round)) ? Number(game.combat.round) : null;
    if (actor.isOwner && typeof actor.setFlag === "function") {
      await actor.setFlag(SYS, "martyrdomPending", {
        sceneId,
        combatId: combatScope,
        round,
        nonce,
        actorUuid: actor.uuid
      }).catch(() => {});
    }
    relayed = await sendGmRequest("loyalMartyrdom", {
      martyrActorUuid: actor.uuid,
      sceneId,
      combatId: combatScope,
      round,
      nonce,
      targets: gmPending.map(p => ({ actorUuid: p.actorUuid, rolled: p.rolled }))
    });
  }
  const restored = [
    ...applied,
    ...gmPending.map(p => `<b>${esc(p.name)}</b> (+${p.rolled} → ${p.next}/${p.cap}${relayed ? "" : ", <i>ГМ применит вручную</i>"})`)
  ];
  await post(actor, `${gi("candle-light")} Мученичество — ${esc(actor.name)}`, [
    "Гибель становится примером. ГМ может превратить одну значимую вещь павшего в реликвию (гл. VI).",
    restored.length ? `Восстановлено 1d5 Очков Судьбы${martyrGift ? " (+1 макс. — Дар Мученика)" : ""}: ${restored.join(", ")}. До конца боя — <b>+10</b> против Страха, Шока и Подавления.` : "Свидетелей среди доступных союзников нет."
  ], rolls);
}
/** +10 против Страха/Шока/Подавления, пока идёт бой, в котором пал мученик. */
export function martyrBonus(actor) {
  const f = actor?.getFlag?.(SYS, "martyrInspired");
  if (!f) return 0;
  return (f === "scene" || f === game.combat?.id) ? 10 : 0;
}

// ── Прегрешение (стр. 8, 194, 213) ───────────────────────────────────────
export async function transgression(actor) {
  const v = loyalVirtueByKey(actor.system.virtue) || loyalVirtueByKey("faith");
  const isFaith = !v || v.key === "faith";
  const res = await DialogV2().wait({
    window: { title: `Прегрешение (${v.label})`, icon: "fa-solid fa-scale-unbalanced" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>Что считать Прегрешением, решает ГМ (нарушение Добродетели, еретические Пути Силы, запретные реликвии, Бремя Святости). Цена: <b>−1 Очко Судьбы</b> (Очки Веры не тратятся); при 0 Очков Судьбы или Знаке «Трещина» (Cor 80+) — <b>+1 Порча от Провала вместо Очка Судьбы</b>.</p>
      <label class="checkbox"><input type="checkbox" name="grave"/> Тяжкое Прегрешение (+1d5 Порчи от Провала, заморозка Знамения${isFaith ? ", блокировка Чудес и скидки −100 xp до искупления" : ", смена Добродетели на Веру до искупления"})</label>
      <label class="checkbox" style="margin-top:4px"><input type="checkbox" name="repeat"/> Повторное за сессию или в финале сессии (потерянное Очко Судьбы не восстановится в начале следующей сессии)</label>`,
    buttons: [{ action: "ok", label: "Совершено", icon: "fa-solid fa-check", default: true, callback: (e, b) => ({ grave: b.form.elements.grave.checked, repeat: b.form.elements.repeat.checked }) }, { action: "no", label: "Отмена" }]
  });
  if (!res || res === "no") return;
  const fate = Number(actor.system.fate?.value) || 0, cor = Number(actor.system.corruption?.value) || 0;
  const crack = cor >= 80; // Знак «Трещина»: +1 Порча от Провала ВМЕСТО потери Очка Судьбы!
  const upd = {}, lines = [], rolls = [];
  let failCorGain = 0;
  if (crack) {
    failCorGain += 1;
    lines.push("Знак «Трещина» (Cor 80+): <b>+1 Порча от Провала</b> вместо потери Очка Судьбы.");
  } else if (fate > 0) {
    upd["system.fate.value"] = fate - 1;
    lines.push(`Очко Судьбы потеряно до конца сессии (осталось ${fate - 1}; Очки Веры не тратятся).${res.repeat ? " <b>Повторное/финальное:</b> не восстановится в начале следующей сессии." : ""}`);
  } else {
    failCorGain += 1;
    lines.push("Очков Судьбы нет: <b>+1 Порча от Провала</b> — сомнение открывает душу Варпу.");
  }
  if (res.grave) {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    failCorGain += r.total;
    upd[`flags.${SYS}.omenFrozen`] = true;
    if (!isFaith) {
      upd["system.virtue"] = "faith";
      lines.push(`<b>Тяжкое Прегрешение:</b> +<b>${r.total}</b> Порчи от Провала, Знамение заморожено; Добродетель «${v.label}» утрачена, персонаж служит Вере до искупления.`);
    } else {
      upd[`flags.${SYS}.faithLocked`] = true;
      lines.push(`<b>Тяжкое Прегрешение против Веры:</b> +<b>${r.total}</b> Порчи от Провала, Знамение заморожено; доступ к Чудесам Веры и скидке −100 xp утрачен до искупления.`);
    }
  }
  if (failCorGain > 0) upd["system.corruption.value"] = cor + failCorGain;
  // Подавляем авто-хук whClaimCor в throne.mjs и рассчитываем итоговый сдвиг Притязания атомарно ниже.
  if (Object.keys(upd).length) await actor.update(upd, { whFailureCor: failCorGain > 0, whNoClaim: true });
  // Гл. VII: тяжкое Прегрешение откатывает ступень святости; Святой платит −1d10 (или −2d10 и гасит Святую Природу при тяжком).
  const sx = await import("./saint.mjs").then(m => m.onTransgression(actor, !!res.grave)).catch(() => ({ lines: [], rolls: [] }));
  lines.push(...(sx.lines || []));
  rolls.push(...(sx.rolls || []));
  // Собственность Бога (гл. II): +1 за полученную Порчу и +1 за Прегрешение Добродетели-отражения — одним атомарным обновлением.
  try {
    const th = await import("./throne.mjs");
    const owner = th.godOwner(actor);
    if (owner) {
      const corGained = (Number(actor.system.corruption?.value) || 0) > cor;
      const mirrorHit = VIRTUE_MIRROR[v.key] === owner;
      const claimDelta = (corGained ? 1 : 0) + (mirrorHit ? 1 : 0);
      if (claimDelta > 0) {
        const reasons = [];
        if (corGained) reasons.push("Получена Порча — Бог крепче держит своё.");
        if (mirrorHit) reasons.push("Прегрешение Добродетели-отражения.");
        await th.shiftClaim(actor, claimDelta, reasons.join(" "));
        if (mirrorHit) lines.push("Бог-хозяин доволен: <b>+1 Притязание</b>.");
      }
    }
  } catch (e) { console.warn("Warhammer DBC | Прегрешение → Притязание:", e); }
  await post(actor, `${gi("scales")} Прегрешение — ${esc(actor.name)}`, lines, rolls);
}

// ── Знамение (ГМ, стр. 7) ────────────────────────────────────────────────
export async function grantOmen(actor) {
  if (!game.user.isGM) return ui.notifications.warn("Знамение дарует ГМ.");
  const key = actor.system.virtue, o = OMENS[key];
  if (!o) return ui.notifications.info("У Веры нет Знамения — её дар Чудеса Веры (гл. VI).");
  if (actor.items.some(i => i.type === "trait" && i.name === o.name)) return ui.notifications.info(`${o.name} уже есть.`);
  let un = o.un;
  if (o.alt) {
    const pick = await DialogV2().wait({
      window: { title: o.name, icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false, content: "<p>Unnatural A (+2) или Unnatural F (+2)?</p>",
      buttons: [{ action: "ag", label: "Ловкость (A)", default: true }, { action: "fel", label: "Обаяние (F)" }]
    });
    if (!pick) return;
    if (pick === "fel") un = o.alt;
  }
  const ok = await DialogV2().confirm({ window: { title: o.name, icon: "fa-solid fa-sun" }, classes: ["warhammer-dbc"], rejectClose: false, content: `<p>Даровать <b>${esc(actor.name)}</b>: ${o.text}</p>` });
  if (!ok) return;
  const trait = {
    name: o.name, type: "trait", img: "systems/warhammer-dbc/assets/icons/gi/sun.svg",
    system: { description: `<p><b>Книга Трона Revised, гл. I.</b> ${o.text}</p><p>Не действует при Порче выше 20 (Молчание Трона), Тяжком Прегрешении или смене Добродетели.</p>`,
      effects: { charBonuses: un.map(([stat, value]) => ({ stat, value })) } },
    flags: { [SYS]: { loyalOmen: key } }
  };
  const items = [trait];
  const pack = game.packs.get(`${SYS}.talents`);
  const index = pack ? await packIndex(pack.collection) : [];
  const have = new Set(actor.items.filter(i => i.type === "talent").map(i => i.name.toLowerCase()));
  const missing = [], duplicates = [], toFetch = [];
  const isPsy = !!(actor.system.isPsyker || Number(actor.system.psyker?.rating) > 0);
  const talentSpecs = o.talents.map(([en, spec]) => (isPsy && o.psyAltTalent && en === "Infused Knowledge") ? o.psyAltTalent : [en, spec]);
  for (const [en, spec] of talentSpecs) {
    const full = spec ? `${en} (${spec})` : en;
    if ([...have].some(n => n.startsWith(full.toLowerCase()))) { duplicates.push(full); continue; }
    const e = index.find(x => x.name.split(" / ")[0].trim().toLowerCase() === en.toLowerCase());
    if (!e) { missing.push(full); continue; }
    toFetch.push({ e, en, full, spec });
  }
  const fetched = await Promise.all(toFetch.map(async ({ e, en, full, spec }) => {
    const doc = (await pack.getDocument(e._id))?.toObject();
    if (!doc) return null;
    if (spec) doc.name = doc.name.replace(en, full);
    doc.system = { ...(doc.system || {}), cost: 0 };
    doc.flags = { ...(doc.flags || {}), [SYS]: { ...(doc.flags?.[SYS] || {}), loyalOmen: key } };
    return doc;
  }));
  for (const doc of fetched) if (doc) items.push(doc);
  await actor.update({ [`flags.${SYS}.omenFrozen`]: false });
  await actor.createEmbeddedDocuments("Item", items);
  await post(actor, `${gi("sun")} ${esc(o.name)} — ${esc(actor.name)}`, [
    o.text,
    duplicates.length ? `<i>Компенсация дубликатов (гл. I, стр. 7): уже есть ${duplicates.join(", ")} — замените на любой дружественный талант того же уровня с одобрения ГМа.</i>` : "",
    missing.length ? `<i>Не найдено в компендиуме, добавить вручную: ${missing.join(", ")}.</i>` : ""
  ].filter(Boolean));
}

// ── Pure Soul / Чистая Душа (X) (гл. IV) + Порча от Провала + очистка Мученичества ──
let _registered = false;

export function registerThroneHooks() {
  if (_registered) return;
  _registered = true;

  registerGmRequestHandler("loyalMartyrdom", async (payload, requester) => {
    if (!requester || !payload || typeof payload !== "object") return;
    const martyrDoc = typeof payload.martyrActorUuid === "string" ? await fromUuid(payload.martyrActorUuid).catch(() => null) : null;
    const martyr = martyrDoc?.actor ?? martyrDoc;
    if (!martyr || martyr.type !== "character" || martyr.system?.alignment !== "loyalist" || !martyr.system?.fate) return;
    if (!requester.isGM && !martyr.testUserPermission?.(requester, "OWNER")) return;
    const infTotal = Number(martyr.system.characteristics?.inf?.total ?? martyr.system.characteristics?.inf?.base) || 0;
    if (infTotal < 10) return;

    // Резолвим авторитетную сцену на стороне ГМа (не доверяем произвольному client sceneId!)
    const rawSceneId = typeof payload.sceneId === "string" ? payload.sceneId.trim() : "";
    const scene = rawSceneId
      ? (game.scenes?.get?.(rawSceneId) ?? (canvas?.scene?.id === rawSceneId ? canvas.scene : null))
      : (canvas?.scene ?? null);
    if (!requester.isGM) {
      if (!scene) return;
      const sceneAllowed = !!scene.active || (requester.viewedScene && requester.viewedScene === scene.id);
      if (!sceneAllowed) return;
    }
    const sceneId = scene?.id || "no-scene";
    const sceneTokens = [...(scene?.tokens ?? [])];

    // Проверяем, что мученик действительно находится на этой сцене и имеет состояние мученичества/гибели
    if (!requester.isGM) {
      if (!sceneTokens.some(t => sameActorRef(t?.actor, martyr))) return;
      if (martyr.getFlag?.(SYS, "martyrdomAppliedScene") === sceneId) return;
      const pending = martyr.getFlag?.(SYS, "martyrdomPending");
      const reqNonce = typeof payload.nonce === "string" ? payload.nonce.trim() : "";
      const nonceOk = !pending?.nonce || (reqNonce !== "" && reqNonce === pending.nonce);
      const actorOk = !pending?.actorUuid || pending.actorUuid === martyr.uuid;
      const combatOk = !pending?.combatId
        || pending.combatId === "scene"
        || !game.combat?.started
        || pending.combatId === game.combat.id;
      const hasPending = !!(pending && pending.sceneId === sceneId && nonceOk && actorOk && combatOk);
      const wVal = Number(martyr.system?.wounds?.value);
      const isDyingOrDead = (Number.isFinite(wVal) && wVal <= 0)
        || !!martyr.statuses?.has?.("dead")
        || !!martyr.system?.conditions?.dead;
      if (!hasPending && !isDyingOrDead) return;
    } else if (martyr.getFlag?.(SYS, "martyrdomAppliedScene") === sceneId) {
      return;
    }

    const martyrGift = martyr.items?.some?.(i => i.type === "talent" && /Martyr'?s Gift|Дар Мученика/i.test(i.name));
    const combatId = (game.combat?.started && (!scene || !game.combat.scene || game.combat.scene.id === scene.id))
      ? game.combat.id
      : "scene";
    const targets = Array.isArray(payload.targets) ? payload.targets.slice(0, 20) : [];
    const seenTargets = new Set();
    let appliedAny = false;
    for (const entry of targets) {
      if (!entry || typeof entry.actorUuid !== "string") continue;
      const rawRolled = Number(entry.rolled);
      if (!Number.isFinite(rawRolled) || rawRolled < 1) continue;
      const rolled = Math.max(1, Math.min(5, Math.round(rawRolled)));
      const doc = await fromUuid(entry.actorUuid).catch(() => null);
      const ally = doc?.actor ?? doc;
      if (!ally || sameActorRef(ally, martyr) || ally.type !== "character" || ally.system?.alignment !== "loyalist" || !ally.system?.fate) continue;
      const allyKey = ally.uuid || ally.id;
      if (seenTargets.has(allyKey)) continue;
      seenTargets.add(allyKey);
      if (!requester.isGM) {
        const allyTok = sceneTokens.find(t => sameActorRef(t?.actor, ally));
        if (!allyTok) continue;
        if (allyTok.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY && !ally.hasPlayerOwner) continue;
      }
      if (ally.getFlag?.(SYS, "martyrScene") === sceneId) continue;
      const cur = Number(ally.system.fate?.value) || 0;
      const max = Number(ally.system.fate?.max) || 0;
      const cap = martyrGift ? max + 1 : max;
      const next = Math.min(cap, cur + rolled);
      await ally.update({
        "system.fate.value": next,
        [`flags.${SYS}.martyrInspired`]: combatId,
        [`flags.${SYS}.martyrScene`]: sceneId
      });
      appliedAny = true;
    }
    if (appliedAny && typeof martyr.update === "function") {
      await martyr.update({
        [`flags.${SYS}.martyrdomAppliedScene`]: sceneId,
        [`flags.${SYS}.martyrdomPending`]: null
      }).catch(() => {});
    }
  });

  if (typeof Hooks === "undefined") return;
  Hooks.on("preUpdateActor", (actor, change, options, userId) => {
    const next = foundry.utils.getProperty(change, "system.corruption.value");
    if (next == null) return;
    const cur = Number(actor.system.corruption?.value) || 0;
    let d = Number(next) - cur;
    if (!(d > 0)) return;
    const isLoyal = actor?.type === "character" && actor.system?.alignment === "loyalist";
    const isCursedLegion = isLoyal && actor.system?.race === "astartes" && ["III", "XII", "XIV", "XV"].includes(actor.system?.geneSeed?.legion);
    // Знак Скверны «Голос» (Cor 60+): у обычного лоялиста (не Сына Проклятого Легиона) вся дальнейшая Порча считается Порчей от Провала.
    const isFailureCor = !!options?.whFailureCor || (isLoyal && cur >= 60 && !isCursedLegion);
    // Живой Святой (гл. VII, стр. 198): иммунен к обычной Порче, получает только Порчу от Провала.
    const isLivingSaint = isLoyal && (Number(actor.system?.sainthood) || 0) >= 3;
    if (!options?.whNoPure && isLivingSaint && !isFailureCor) {
      foundry.utils.setProperty(change, "system.corruption.value", cur);
      if (actor.isOwner && game.user.id === userId) {
        ui.notifications.info(`${actor.name}: Живой Святой — иммунитет к обычной Порче (действует только Порча от Провала).`);
      }
      return;
    }
    if (!options?.whNoPure) {
      const pure = actor.items.filter(i => i.type === "trait" && /^Pure Soul|Чистая Душа/i.test(i.name))
        .reduce((s, i) => s + (Number(i.system?.rating) || Number(/\((\d+)\)/.exec(i.name)?.[1]) || 1), 0);
      if (pure > 0) {
        // Книга Трона Revised (стр. 15, 128): обычная Порча снижается до 0, Порча от Провала — до минимума 1!
        const minGain = isFailureCor ? 1 : 0;
        const got = Math.max(minGain, d - pure);
        if (got !== d) {
          foundry.utils.setProperty(change, "system.corruption.value", cur + got);
          if (actor.isOwner && game.user.id === userId) {
            ui.notifications.info(`${actor.name}: Чистая Душа — Порча +${got} вместо +${d}${isFailureCor ? " (Порча от Провала, мин. 1)" : ""}.`);
          }
          d = got;
        }
      }
    }
    if (isFailureCor && d > 0) {
      const prevFail = Number(actor.system.failureCorruption) || 0;
      foundry.utils.setProperty(change, "system.failureCorruption", prevFail + d);
    }
  });
  Hooks.on("deleteCombat", async (combat) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const seen = new Set();
    const worldBatch = [];
    const synthActors = [];
    const check = (a) => {
      if (!a || seen.has(a)) return;
      seen.add(a);
      const f = a.getFlag?.(SYS, "martyrInspired");
      if (!f || (f !== combat.id && f !== "scene")) return;
      if (!a.isToken && a.id && typeof Actor?.updateDocuments === "function") {
        worldBatch.push({ _id: a.id, [`flags.${SYS}.-=martyrInspired`]: null });
      } else {
        synthActors.push(a);
      }
    };
    for (const a of game.actors ?? []) check(a);
    for (const c of combat.combatants ?? []) check(c.actor);
    for (const t of (combat.scene ?? canvas?.scene)?.tokens ?? []) check(t.actor);
    if (worldBatch.length) await Actor.updateDocuments(worldBatch);
    if (synthActors.length) await Promise.all(synthActors.map(a => a.unsetFlag(SYS, "martyrInspired")));
  });
}
