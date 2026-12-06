// module/loyalists/fate.mjs
// ════════════════════════════════════════════════════════════════════════
//  Книга Трона, гл. I «Служение Трону»: смерть и спасение лоялиста,
//  Прегрешения против Добродетели/Веры и Знамения.
// ════════════════════════════════════════════════════════════════════════
import { loyalVirtueByKey } from "../constants/imperial-faith.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { ipCard, VIRTUE_MIRROR } from "../apps/infamy-points.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { packIndex } from "../helpers/pack-cache.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;
const infBase = (a) => Number(a.system.characteristics?.inf?.base) || 0;
const meta = (a) => { const v = loyalVirtueByKey(a.system.virtue) || loyalVirtueByKey("faith"); return { gc: v.color, gc2: v.gc2, sigil: v.sigil }; };
const post = (actor, title, lines, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }), content: ipCard(meta(actor), title, lines), rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined
}, chatMode()));

/** Знамения Добродетелей (гл. I). У Веры Знамения нет — её дар Чудеса. */
export const OMENS = {
  valour:     { name: "Знамение Доблести", un: [["s", 2]], talents: [["Resistance", "Fear"]],
    text: "Unnatural S (+2), Талант Resistance (Fear). Может впадать в Ярость (Праведный Гнев) свободным действием и выходить из неё тестом W+10." },
  insight:    { name: "Знамение Прозрения", un: [["wp", 2], ["per", 2]], talents: [],
    text: "Unnatural W (+2) и Unnatural P (+2). Тесты Deceive против него получают −20." },
  fortitude:  { name: "Знамение Стойкости", un: [["t", 2]], talents: [["True Grit"]],
    text: "Unnatural T (+2), Талант True Grit. Иммунитет к обычным (не варповым) болезням." },
  perfection: { name: "Знамение Чистоты", un: [["ag", 2]], alt: [["fel", 2]], talents: [["Heightened Senses", "Sight, Hearing"]],
    text: "Unnatural A (+2) или Unnatural F (+2) — по решению ГМа, Талант Heightened Senses (Sight, Hearing). Иммунитет к пыткам." }
};

// ── Смерть и спасение ────────────────────────────────────────────────────
async function salvation(actor, { label, infDie, infBase: add, insDie }) {
  if ((Number(actor.system.sainthood) || 0) >= 3)
    return ui.notifications.warn("Живой Святой не использует Чудесное Спасение и Божественную Защиту — он Неугасим (гл. VII).");
  const saintBlood = actor.system.subrace === "saintBlood"
    || actor.items.some(i => i.type === "trait" && /Saint Blood|Кровь Святого/i.test(i.name));
  const ok = await DialogV2().confirm({
    window: { title: label, icon: "fa-solid fa-dove" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> должен умереть. ${label}: навсегда −(${infDie}+${add}) Влияния и +${insDie} Безумия (вместо Порчи). Эффект, вызвавший смерть, игнорируется.</p>
      ${saintBlood ? "<p><b>Кровь Святого:</b> кубики потерянного Влияния и Безумия бросаются дважды, выбирается меньшее значение.</p>" : ""}
      <p>Если Влияние опустится до 0 — спасение не сработает.</p>`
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
  await actor.update({ "system.characteristics.inf.base": after, "system.insanity.value": ins });
  const failed = after <= 0;
  await post(actor, `${failed ? gi("skull-crossed-bones") : gi("sparkles")} ${label} — ${esc(actor.name)}`, [
    `Влияние навсегда: <b>−${ri.total}</b> (${before} → ${after}). Безумие: <b>+${rs.total}</b> (всего ${ins}).`,
    sbNote,
    failed ? "<b>Влияние иссякло — чуда не случилось.</b> Персонаж умирает, а Империум забывает его имя."
      : "Эффект, вызвавший смерть, проигнорирован. О спасённом начинают шептаться."
  ].filter(Boolean), rolls);
}
export const miraculousEscape = (actor) => salvation(actor, { label: "Чудесное Спасение", infDie: "1d10", infBase: 10, insDie: "1d10" });
export const divineProtection = (actor) => salvation(actor, { label: "Божественная Защита", infDie: "1d5", infBase: 5, insDie: "1d5" });

/** Мученичество: павший принимает смерть ради долга — союзники на сцене черпают в этом силу. */
export async function martyrdom(actor) {
  const scene = canvas?.scene ?? game.scenes?.viewed;
  const allies = [];
  for (const t of scene?.tokens ?? []) {
    const a = t.actor;
    if (!a || a.id === actor.id || a.type !== "character" || a.system.alignment !== "loyalist") continue;
    if (t.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY && !a.hasPlayerOwner) continue;
    if (!allies.includes(a)) allies.push(a);
  }
  const martyrGift = actor.items.some(i => i.type === "talent" && /Martyr'?s Gift|Дар Мученика/i.test(i.name));
  const ok = await DialogV2().confirm({
    window: { title: "Мученичество", icon: "fa-solid fa-dove" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> сознательно принимает смерть, исполняя долг, хотя мог бы спастись.</p>
      <p>Союзники, видевшие гибель, восстановят все Очки Судьбы${martyrGift ? " <b>+1 сверх максимума (Дар Мученика)</b>" : ""} и до конца боя получат +10 против Страха, Шока и Подавления.</p>
      <p>На сцене: ${allies.length ? allies.map(a => `<b>${esc(a.name)}</b>`).join(", ") : "<i>союзников-лоялистов нет</i>"}. Кто не видел смерти — ГМ уберёт вручную.</p>`
  });
  if (!ok) return;
  const combat = game.combat?.id || "";
  for (const a of allies) {
    const max = Number(a.system.fate?.max) || 0;
    const targetFate = martyrGift ? max + 1 : max;
    if (a.isOwner) await a.update({ "system.fate.value": Math.max(Number(a.system.fate?.value) || 0, targetFate), [`flags.${SYS}.martyrInspired`]: combat || "scene" });
  }
  await post(actor, `${gi("candle-light")} Мученичество — ${esc(actor.name)}`, [
    "Гибель становится примером. ГМ может превратить вещи павшего в реликвии (гл. VI).",
    allies.length ? `Очки Судьбы восстановлены${martyrGift ? " (+1 сверх максимума — Дар Мученика)" : ""}: ${allies.map(a => `<b>${esc(a.name)}</b>`).join(", ")}. До конца боя — <b>+10</b> против Страха, Шока и Подавления.` : "Свидетелей среди союзников нет."
  ]);
}
/** +10 против Страха/Шока/Подавления, пока идёт бой, в котором пал мученик. */
export function martyrBonus(actor) {
  const f = actor?.getFlag?.(SYS, "martyrInspired");
  if (!f) return 0;
  return (f === "scene" || f === game.combat?.id) ? 10 : 0;
}

// ── Прегрешение ──────────────────────────────────────────────────────────
export async function transgression(actor) {
  const v = loyalVirtueByKey(actor.system.virtue) || loyalVirtueByKey("faith");
  const isFaith = !v || v.key === "faith";
  const res = await DialogV2().wait({
    window: { title: `Прегрешение (${v.label})`, icon: "fa-solid fa-scale-unbalanced" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>Что считать Прегрешением, решает ГМ (нарушение Добродетели, еретические Пути Силы, запретные реликвии, Бремя Святости). Цена: <b>−1 Очко Судьбы</b> до конца сессии; если очков нет — <b>1 Порча</b> (от Провала).</p>
      <label class="checkbox"><input type="checkbox" name="grave"/> Тяжкое Прегрешение${isFaith ? " (откат ступени Святости / суровая епитимья)" : " — Добродетель сменяется Верой до искупления"}</label>`,
    buttons: [{ action: "ok", label: "Совершено", icon: "fa-solid fa-check", default: true, callback: (e, b) => ({ grave: b.form.elements.grave.checked }) }, { action: "no", label: "Отмена" }]
  });
  if (!res || res === "no") return;
  const fate = Number(actor.system.fate?.value) || 0, cor = Number(actor.system.corruption?.value) || 0;
  const crack = cor >= 80; // Знак «Трещина»: Порча даже при Очках Судьбы
  const upd = {}, lines = [];
  if (fate > 0) { upd["system.fate.value"] = fate - 1; lines.push(`Очко Судьбы потеряно до конца сессии (осталось ${fate - 1}).`); }
  if (fate <= 0 || crack) { upd["system.corruption.value"] = cor + 1; lines.push(`${crack && fate > 0 ? "Трещина: " : "Очков нет: "}<b>+1 Порча</b> — сомнение открывает душу Варпу.`); }
  if (res.grave && !isFaith) { upd["system.virtue"] = "faith"; lines.push(`<b>Тяжкое Прегрешение:</b> Добродетель «${v.label}» утрачена, персонаж служит Вере до искупления.`); }
  else if (res.grave && isFaith) { lines.push(`<b>Тяжкое Прегрешение против Веры</b> — требуется искупление и епитимья.`); }
  if (Object.keys(upd).length) await actor.update(upd, { whFailureCor: true });
  // Гл. VII: тяжкое Прегрешение откатывает ступень святости; Святой платит 1d10 Влияния.
  const sx = await import("./saint.mjs").then(m => m.onTransgression(actor, !!res.grave)).catch(() => ({ lines: [], rolls: [] }));
  lines.push(...(sx.lines || []));
  // Собственность Бога (гл. II): Прегрешение Добродетели-отражения хозяина — +1 Притязание.
  try {
    const th = await import("./throne.mjs");
    const owner = th.godOwner(actor);
    if (owner && VIRTUE_MIRROR[v.key] === owner) { await th.shiftClaim(actor, 1, "Прегрешение Добродетели-отражения"); lines.push("Бог-хозяин доволен: <b>+1 Притязание</b>."); }
  } catch (e) { console.warn("Warhammer DBC | Прегрешение → Притязание:", e); }
  await post(actor, `${gi("scales")} Прегрешение — ${esc(actor.name)}`, lines, sx.rolls || []);
}

// ── Знамение (ГМ) ────────────────────────────────────────────────────────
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
    system: { description: `<p><b>Книга Трона, гл. I.</b> ${o.text}</p><p>Не действует, пока Порча выше 20 (Знак «Молчание Трона»).</p>`,
      effects: { charBonuses: un.map(([stat, value]) => ({ stat, value })) } },
    flags: { [SYS]: { loyalOmen: key } }
  };
  const items = [trait];
  const pack = game.packs.get(`${SYS}.talents`);
  const index = pack ? await packIndex(pack.collection) : [];
  const have = new Set(actor.items.filter(i => i.type === "talent").map(i => i.name.toLowerCase()));
  const missing = [];
  const toFetch = [];
  for (const [en, spec] of o.talents) {
    const full = spec ? `${en} (${spec})` : en;
    if ([...have].some(n => n.startsWith(full.toLowerCase()))) continue;
    const e = index.find(x => x.name.split(" / ")[0].trim().toLowerCase() === en.toLowerCase());
    if (!e) { missing.push(full); continue; }
    toFetch.push({ e, en, full, spec });
  }
  const fetched = await Promise.all(toFetch.map(async ({ e, en, full, spec }) => {
    const doc = (await pack.getDocument(e._id))?.toObject();
    if (!doc) return null;
    if (spec) doc.name = doc.name.replace(en, full);
    return doc;
  }));
  for (const doc of fetched) if (doc) items.push(doc);
  await actor.createEmbeddedDocuments("Item", items);
  await post(actor, `${gi("sun")} ${esc(o.name)} — ${esc(actor.name)}`, [o.text, missing.length ? `<i>Не найдено в компендиуме, добавить вручную: ${missing.join(", ")}.</i>` : ""].filter(Boolean));
}

// ── Pure Soul / Чистая Душа (X) (гл. IV) + очистка флага Мученичества после боя ──
export function registerThroneHooks() {
  Hooks.on("preUpdateActor", (actor, change, options) => {
    if (options?.whNoPure) return;
    const next = foundry.utils.getProperty(change, "system.corruption.value");
    if (next == null) return;
    const cur = Number(actor.system.corruption?.value) || 0, d = Number(next) - cur;
    if (!(d > 0)) return;
    const pure = actor.items.filter(i => i.type === "trait" && /^Pure Soul|Чистая Душа/i.test(i.name))
      .reduce((s, i) => s + (Number(i.system?.rating) || Number(/\((\d+)\)/.exec(i.name)?.[1]) || 1), 0);
    if (!pure) return;
    const got = Math.max(1, d - pure);
    if (got === d) return;
    foundry.utils.setProperty(change, "system.corruption.value", cur + got);
    if (actor.isOwner && game.user.id === (options?.userId ?? game.user.id)) ui.notifications.info(`${actor.name}: Чистая Душа — Порча +${got} вместо +${d}.`);
  });
  Hooks.on("deleteCombat", async (combat) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    for (const a of game.actors ?? []) {
      const f = a.getFlag?.(SYS, "martyrInspired");
      if (f && (f === combat.id || f === "scene")) await a.unsetFlag(SYS, "martyrInspired");
    }
  });
}
