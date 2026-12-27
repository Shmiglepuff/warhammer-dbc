// module/necrons/console.mjs
// ════════════════════════════════════════════════════════════════════════
//  Некрокузнец (Расхититель Гробниц) — строго по «Liber Aeternum» (стр. 96–102).
//  Два носителя: Человек (Фрейм) и Астартес (Панцирный Контур Расхитителя Гробниц).
//  Пять Стадий, Полевой Съём ЖМ, Ковка ЖМ (R1 2 / R2 4 / R3 8 / R4 14),
//  Двурежимный Взломанный Протокол (Боевой Троян + Порабощение), Маскировка,
//  Форсаж, Импульс Реконструкции, Фазовые техники, Узурпация (TU −20),
//  9 Общих Таинств (S4 гибрид ⚙/⚡ и S5 Нодальный Реактор CR 3) и Притворство.
// ════════════════════════════════════════════════════════════════════════
import { evalTest, signedDeg, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { applyChatMode } from "../helpers/utils.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { NECRON_BOOK, NECRON_SRC, computeMaxNodalCharges } from "../constants/necrons/core.mjs";
import { NECRO_STAGES, NECRO_STAGE_GRANTS, NECRO_STAGE_TRAITS, NECRO_FRAME_TRAIT, NECRO_CARAPACE_TRAIT } from "../constants/necrons/elites-necrosmith.mjs";
import { NECROSMITH_RITES, CRYPTEK_PRETENSE } from "../constants/necrons/arcana.mjs";

const SYS = "warhammer-dbc";
const DialogV2 = () => foundry.applications.api.DialogV2;

const ch = (a, k, f = "total") => Number(a?.system?.characteristics?.[k]?.[f]) || 0;
const techUse = (a) => Number(a?.system?.skills?.techUse?.total) || 0;
const necronLore = (a) => {
  const arr = a?.system?.groupSkills?.forbiddenLore || [];
  const hit = arr.find(s => /некрон|necron/i.test(String(s?.specialty || "")));
  if (hit && Number(hit.total) > 0) return Number(hit.total);
  return ch(a, "int") + 10;
};
const guard = (t) => ch(t, "int") > ch(t, "wp")
  ? { k: "int", label: "I", v: ch(t, "int") }
  : { k: "wp", label: "W", v: ch(t, "wp") };
const sizeBonus = (t) => Math.max(0, Number(t?.system?.sizeTotal ?? t?.system?.size) || 0) * 10;
const targetActor = () => [...(game.user?.targets ?? [])].map(t => t.actor).find(Boolean) || null;

/** Определяет законный носитель Некрокузнеца: "astartes" (Панцирный Контур) или "human" (Фрейм). */
export function necrosmithCarrier(actor) {
  const explicit = actor?.getFlag?.(SYS, "necrosmithCarrier") || actor?.getFlag?.(SYS, "necron")?.carrier;
  if (explicit === "astartes" || explicit === "human") return explicit;
  const race = String(actor?.system?.race || "").toLowerCase();
  if (/astartes|csm|space\s*marine|астартес|космодесант/i.test(race)) return "astartes";
  return "human";
}

/** Текущая Стадия Некрокузнеца (0–5) с совместимостью со старыми флагами. */
export function necroStage(actor) {
  const direct = actor?.getFlag?.(SYS, "necrosmithStage");
  if (direct !== undefined && direct !== null) return Math.max(0, Math.min(5, Number(direct) || 0));
  const nFlag = actor?.getFlag?.(SYS, "necron")?.stage;
  if (nFlag !== undefined && nFlag !== null) return Math.max(0, Math.min(5, Number(nFlag) || 0));
  const legacy = actor?.getFlag?.(SYS, "nl")?.necroStage;
  return Math.max(0, Math.min(5, Number(legacy) || 0));
}

export function hackState(actor) {
  const f = actor?.getFlag?.(SYS, "nlHack") || {};
  return {
    hacking: Array.isArray(f.hacking) ? f.hacking : [],
    slaves: Array.isArray(f.slaves) ? f.slaves : [],
    livingMetal: Math.max(0, Number(f.livingMetal) || 0),
    masked: !!f.masked,
    overclocked: (f.overclocked && typeof f.overclocked === "object") ? f.overclocked : {},
    nodalSpent: Math.max(0, Number(f.nodalSpent) || 0)
  };
}

const saveHack = (actor, st) => actor.update({
  [`flags.${SYS}.nlHack`]: {
    hacking: st.hacking,
    slaves: st.slaves,
    livingMetal: Math.max(0, Number(st.livingMetal) || 0),
    masked: !!st.masked,
    overclocked: (st.overclocked && typeof st.overclocked === "object") ? st.overclocked : {},
    nodalSpent: Math.max(0, Number(st.nodalSpent) || 0)
  }
});

/** Предел Порабощённых по Стадиям (Liber Aeternum, стр. 97): ⌈I.b/2⌉ → (ст. 2) I.b → (ст. 5) I.b + ⌈P.b/2⌉. */
export function slaveLimit(actor) {
  const ib = ch(actor, "int", "bonus"), pb = ch(actor, "per", "bonus"), st = necroStage(actor);
  if (st >= 5) return ib + Math.ceil(pb / 2);
  if (st >= 2) return ib;
  return Math.max(1, Math.ceil(ib / 2));
}

/** На Стадии 5 способности стоят Нодальные Заряды (CR 3); на Стадиях 0–4 — Когницию (⚙). */
async function spendActionResource(actor, n) {
  if (!n) return true;
  if (necroStage(actor) >= 5) {
    const st = hackState(actor);
    const max = computeMaxNodalCharges(actor, 3);
    const avail = Math.max(0, max - st.nodalSpent);
    if (avail < n) { ui.notifications.warn(`Недостаточно Нодальных Зарядов (${avail}/${n}◈).`); return false; }
    st.nodalSpent = Math.min(max, st.nodalSpent + n);
    await saveHack(actor, st);
    return true;
  }
  const cog = actor?.system?.cognition;
  if (!cog || !Number(cog.max)) return true;
  const cur = Number(cog.value) || 0;
  if (cur < n) { ui.notifications.warn(`Недостаточно Когниции (${cur}/${n}⚙).`); return false; }
  await actor.update({ "system.cognition.value": Math.max(0, cur - n) });
  return true;
}

const rollTest = async (actor, charKey, baseThr) => {
  const fatPen = actor ? evaluateFatiguePenalty(actor, charKey).penalty : 0;
  const thr = baseThr + fatPen;
  const opts = actor ? testOpts(actor, charKey) : {};
  const r = await new Roll("1d100").evaluate();
  return { r, thr, fatPen, t: evalTest(r.total, thr, opts), s: signedDeg(r.total, thr, opts) };
};
const line = (who, x) => `<div class="roll-threshold">${who}: порог <b>${x.thr}</b>${x.fatPen ? ` (Усталость ${x.fatPen})` : ""}, бросок <b>${x.r.total}</b> — ${x.t.success ? `успех ${x.t.deg} ст.` : `провал ${x.t.deg} ст.`}${x.t.critFail ? " (крит. провал)" : ""}</div>`;
export const necronCard = (title, body) => `<div class="wh-roll-result ncr-chat-card"><div class="roll-header">${gi("circuitry")} ${title}</div>${body}</div>`;
const post = (actor, title, body, rolls = []) => ChatMessage.create(applyChatMode({
  speaker: ChatMessage.getSpeaker({ actor }),
  rolls,
  sound: rolls.length ? CONFIG.sounds.dice : undefined,
  content: necronCard(title, body)
}));

function buildClawsItem(claws, stage) {
  return {
    name: "Когти Некродермиса",
    type: "weapon",
    img: "systems/warhammer-dbc/assets/necron-icons/ic-enmitic.webp",
    flags: { [SYS]: { nlNecro: stage, necroClaws: true } },
    system: {
      book: NECRON_BOOK,
      source: `${NECRON_SRC} · Некрокузнец Ст.${stage}`,
      class: "Melee",
      damage: claws.dmg,
      damageType: "Energy",
      penetration: claws.pen,
      special: claws.props,
      equipped: true,
      description: `Встроенные Когти Некродермиса (Стадия ${stage}, добавляют S.b к урону; заменяют DNW).`
    }
  };
}

/** Шаг Стадии Некрокузнеца (0–5) строго по Liber Aeternum (стр. 96–102) с учётом носителя (Астартес/Человек) и капов. */
export async function necroStep(actor, d) {
  const cur = necroStage(actor);
  const next = Math.max(0, Math.min(5, cur + d));
  if (next === cur) return;
  const carrier = necrosmithCarrier(actor);
  const carrierLabel = carrier === "astartes" ? "Панцирный Контур Расхитителя Гробниц (Астартес)" : "Фрейм Расхитителя Гробниц (Человек)";

  if (d > 0) {
    const s = NECRO_STAGES[next];
    const infT = Number(actor.system?.characteristics?.inf?.total) || 0;
    const ok = await DialogV2().confirm({
      window: { title: `Некрокузня · Стадия ${next}: ${s.name}` }, classes: ["warhammer-dbc"],
      content: `<p><b>Носитель:</b> ${esc(carrierLabel)}</p>
        <p><b>Стоимость:</b> ${s.xp} xp.</p>
        <p><b>Требования:</b> ${esc(s.req)}${s.inf && infT < s.inf ? ` <span class="ncr-warn">(у персонажа Inf ${infT})</span>` : ""}</p>
        <p><b>Образец:</b> ${esc(s.sample)}</p>
        <p><b>Даёт:</b> ${esc(s.gain)}</p>
        <p><b>Цена Живого Металла:</b> +1d5 Безумия${next === 3 || next === 5 ? ", −1 к максимуму ОС/ОБ навсегда (мин. 1)" : ""}.</p>`
    });
    if (!ok) return;

    const grant = NECRO_STAGE_GRANTS[next] || {};
    const toAdd = [];
    const stageTrait = NECRO_STAGE_TRAITS[next];
    if (stageTrait && !actor.items.some(i => i.name === stageTrait.name)) {
      toAdd.push({ ...stageTrait, flags: { [SYS]: { nlNecro: next } } });
    }
    const carrierTrait = carrier === "astartes" ? NECRO_CARAPACE_TRAIT : NECRO_FRAME_TRAIT;
    if (!actor.items.some(i => i.name === carrierTrait.name)) {
      toAdd.push({ ...carrierTrait, flags: { [SYS]: { nlNecro: 0 } } });
    }

    // Обновляем или создаём Machine (X) и Regeneration (X)
    const upsertRated = async (re, name, rating, desc) => {
      const existing = actor.items.find(i => i.type === "trait" && re.test(i.name));
      if (existing) {
        if ((Number(existing.system?.rating) || 0) < rating) {
          await existing.update({ name: `${name} (${rating})`, "system.hasRating": true, "system.rating": rating });
        }
      } else {
        toAdd.push({
          name: `${name} (${rating})`,
          type: "trait",
          flags: { [SYS]: { nlNecro: next } },
          system: { book: NECRON_BOOK, source: NECRON_SRC, hasRating: true, rating, description: desc, benefit: desc }
        });
      }
    };
    if (grant.machine) await upsertRated(/^machine\b|машина/i, "Machine / Машина", grant.machine, "Некродермисная оболочка Некрокузнеца (кап AP 14 с СБ; с Терминатором макс. +3 AP).");
    if (grant.regen) await upsertRated(/^regeneration\b|регенерация/i, "Regeneration / Регенерация", grant.regen, "Живой Металл поверх Machine (тест T +0 в начале хода).");

    if (grant.claws) {
      const existingClaws = actor.items.find(i => i.type === "weapon" && (/когти некродермиса/i.test(i.name) || i.getFlag?.(SYS, "necroClaws")));
      if (existingClaws) {
        await existingClaws.update({
          "system.damage": grant.claws.dmg,
          "system.penetration": grant.claws.pen,
          "system.special": grant.claws.props
        });
      } else {
        toAdd.push(buildClawsItem(grant.claws, next));
      }
    }

    if (toAdd.length) await actor.createEmbeddedDocuments("Item", toAdd);

    const insRoll = await new Roll("1d5").evaluate();
    const upd = {
      "system.insanity.value": (Number(actor.system?.insanity?.value) || 0) + insRoll.total,
      [`flags.${SYS}.necrosmithStage`]: next,
      [`flags.${SYS}.necrosmithCarrier`]: carrier,
      [`flags.${SYS}.necron.stage`]: next,
      [`flags.${SYS}.nl.necroStage`]: next
    };
    if (grant.fateDelta) {
      const curMod = Number(actor.getFlag?.(SYS, "fateMaxMod")) || 0;
      const fMax = Number(actor.system?.fate?.max) || 1;
      const newMax = Math.max(1, fMax + grant.fateDelta);
      upd[`flags.${SYS}.fateMaxMod`] = curMod + grant.fateDelta;
      if ((Number(actor.system?.fate?.value) || 0) > newMax) upd["system.fate.value"] = newMax;
    }
    await actor.update(upd);
    await post(actor, `Некрокузня · Стадия ${next}: ${esc(s.name)}`,
      `${esc(actor.name)} (${esc(carrierLabel)}) переходит на Стадию <b>${next}</b>. <b>Цена Живого Металла:</b> +${insRoll.total} Безумия${grant.fateDelta ? ", максимум ОС/ОБ −1 (мин. 1)" : ""}.`,
      [insRoll]);
  } else {
    const gone = actor.items.filter(i => Number(i.getFlag?.(SYS, "nlNecro")) === cur && !i.getFlag?.(SYS, "necroClaws"));
    if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone.map(i => i.id));
    const upd = {
      [`flags.${SYS}.necrosmithStage`]: next,
      [`flags.${SYS}.necron.stage`]: next,
      [`flags.${SYS}.nl.necroStage`]: next
    };
    if (cur === 3 || cur === 5) {
      const curMod = Number(actor.getFlag?.(SYS, "fateMaxMod")) || 0;
      if (curMod < 0) upd[`flags.${SYS}.fateMaxMod`] = curMod + 1;
    }
    await actor.update(upd);
  }
}

/** Двурежимный Взломанный Протокол (Боевой Троян 3 режима ИЛИ длительный захват, стр. 97). */
export async function runBrokenProtocol(actor) {
  const tgt = targetActor();
  if (!tgt) return ui.notifications.warn("Отметьте конструкт некронов целью (T).");
  const st = hackState(actor), uuid = tgt.uuid, name = tgt.name;
  if (st.slaves.some(s => s.uuid === uuid)) return ui.notifications.info(`${name} уже Порабощён.`);

  const mode = await DialogV2().wait({
    window: { title: `Двурежимный Взломанный Протокол: ${name}` }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p><b>Дистанция:</b> I.b × 3 м (${ch(actor, "int", "bonus") * 3} м). Встречный <b>Tech-Use (I) −10</b> vs I/W цели (+10 за Size &gt; 0).</p>`,
    buttons: [
      { action: "ff", label: "Троян: Огонь по своим (1 ход)", default: true },
      { action: "paralyze", label: "Троян: Паралич (удержание)" },
      { action: "enslave", label: "Порабощение (≤25% HP / Стазис)" }
    ]
  });
  if (!mode) return;

  const g = guard(tgt), sz = sizeBonus(tgt), hours = Math.max(1, ch(tgt, "wp", "bonus"));
  const a = await rollTest(actor, "int", techUse(actor) - 10);
  const b = await rollTest(tgt, g.k, g.v + sz);
  const win = a.t.success && (!b.t.success || a.s > b.s);
  if (win && mode !== "ff" && !st.hacking.some(h => h.uuid === uuid)) {
    st.hacking.push({ uuid, name, hours, mode });
    await saveHack(actor, st);
  }
  const winText = mode === "ff"
    ? `${esc(name)} перенаправлен Боевым Трояном и атакует ближайшего Некрона на 1 ход!`
    : mode === "enslave"
      ? `${esc(name)} временно Порабощён на сцену! Для постоянного захвата проведите 10-мин Полевой Ритуал и нажмите ✔.`
      : `${esc(name)} парализован, пока Кузнец удерживает связь. Нажмите ✔ в «НЕКРОКУЗНЕ» после завершения взлома.`;
  await post(actor, `Взломанный Протокол: ${esc(name)}`,
    `${line(esc(actor.name), a)}${line(`${esc(name)} (${g.label}${sz ? `+${sz}` : ""})`, b)}
     <div class="roll-outcome">${win ? `<span class="roll-success">${winText}</span>` : `<span class="roll-failure">Командная матрица ${esc(name)} устояла.</span>`}</div>`,
    [a.r, b.r]);
}

export async function finishBrokenProtocol(actor, i) {
  const st = hackState(actor), h = st.hacking[Number(i)];
  if (!h) return;
  st.hacking.splice(Number(i), 1);
  if (!st.slaves.some(s => s.uuid === h.uuid)) st.slaves.push({ uuid: h.uuid, name: h.name, tapped: false });
  let dropped = "";
  while (st.slaves.length > slaveLimit(actor)) dropped = st.slaves.shift()?.name || "";
  await saveHack(actor, st);
  await post(actor, `Конструкт Порабощён: ${esc(h.name)}`,
    `<div class="roll-outcome"><span class="roll-success">${esc(h.name)} подчинён воле ${esc(actor.name)}.${dropped ? ` Лимит превышен — потерян контроль над <b>${esc(dropped)}</b>.` : ""}</span></div>`);
}

export async function dropHacking(actor, i) { const st = hackState(actor); st.hacking.splice(Number(i), 1); await saveHack(actor, st); }
export async function releaseSlave(actor, i) { const st = hackState(actor); st.slaves.splice(Number(i), 1); await saveHack(actor, st); }
export async function deltaLivingMetal(actor, d) { const st = hackState(actor); st.livingMetal = Math.max(0, st.livingMetal + (Number(d) || 0)); await saveHack(actor, st); }

export async function toggleSlavePowerTap(actor, i) {
  const st = hackState(actor), s = st.slaves[Number(i)];
  if (!s) return;
  if (s.tapped) {
    s.tapped = false;
    await saveHack(actor, st);
    return post(actor, `Питание отключено: ${esc(s.name)}`, `<div class="roll-outcome">${esc(s.name)} отсоединён от энергоустройства.</div>`);
  }
  const a = await rollTest(actor, "int", techUse(actor) - 20);
  if (a.t.success) { s.tapped = true; await saveHack(actor, st); }
  await post(actor, `Питание от конструкта: ${esc(s.name)}`,
    `${line(`${esc(actor.name)} (Tech-Use−20, 5 Ходов)`, a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">${esc(s.name)} подключён к энергоустройству (−10 Ран и обездвижен). Без перезарядки и иммунитет к Haywire; на 96–00 — разряд <b>1d10 E</b> всем в 1 м.</span>`
      : `<span class="roll-failure">Подключение не удалось.</span>`}</div>`, [a.r]);
}

/** Полевой Съём ЖМ (Стадия 1+, Полудействие над павшим конструктом, 1/труп, стр. 98). */
export async function runFieldSalvage(actor) {
  const healRoll = await new Roll("1d5").evaluate();
  const isS5 = necroStage(actor) >= 5;
  const st = hackState(actor);
  const upd = {};
  const curW = Number(actor.system?.wounds?.value) || 0;
  const maxW = Number(actor.system?.wounds?.max) || 0;
  if (maxW > 0) upd["system.wounds.value"] = Math.min(maxW, curW + healRoll.total);
  if (isS5) {
    st.nodalSpent = Math.max(0, st.nodalSpent - 2);
    await saveHack(actor, st);
  } else if (Number(actor.system?.cognition?.max) > 0) {
    upd["system.cognition.value"] = Math.min(Number(actor.system.cognition.max), (Number(actor.system.cognition.value) || 0) + 1);
  }
  if (Object.keys(upd).length) await actor.update(upd);
  await post(actor, "Полевой Съём ЖМ (Полудействие)",
    `<div class="roll-outcome"><span class="roll-success">Извлечён живой некродермис: восстановлено <b>+${healRoll.total} Ран</b> и <b>${isS5 ? "+2 Нодальных Заряда" : "+1⚙ Когниции"}</b>!</span></div>`,
    [healRoll]);
}

/** Ковка Некродермиса — разборка обломков (Liber Aeternum: Воин/Рой 1, Бессм./Паук 2, Владыка/Техника 3–4 ЖМ). */
export async function runSalvage(actor) {
  const choice = await DialogV2().wait({
    window: { title: "Ковка Некродермиса — разборка обломков" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>10 мин на разборку неактивного/уничтоженного некронского объекта (1 раз с объекта).<br/>
      <small>Добыча ЖМ: Воин/Рой — 1 · Бессмертный/Призрак/Паук — 2 · Владыка/Техника — 3–4. Сборка (Гл. VII): R1 — 2, R2 — 4, R3 — 8, R4 — 14 ЖМ.</small></p>
      <div class="ncr-row"><label>Тип трофея (ЖМ)</label>
        <select name="yield"><option value="1">Воин / Рой (+1 ЖМ)</option><option value="2">Бессмертный / Призрак / Паук (+2 ЖМ)</option><option value="3">Владыка / Лёгкая техника (+3 ЖМ)</option><option value="4">Тяжёлая техника / Монолит (+4 ЖМ)</option></select>
      </div>`,
    buttons: [
      { action: "shop", label: "Кузня / Мастерская (TU +0)", default: true, callback: (_e, b) => ({ mod: 0, y: Number(b.form?.querySelector('[name="yield"]')?.value) || 1 }) },
      { action: "field", label: "Полевые условия (TU −20)", callback: (_e, b) => ({ mod: -20, y: Number(b.form?.querySelector('[name="yield"]')?.value) || 1 }) }
    ]
  });
  if (!choice) return;
  const a = await rollTest(actor, "int", techUse(actor) + choice.mod);
  const st = hackState(actor);
  if (a.t.success) { st.livingMetal += choice.y; await saveHack(actor, st); }
  await post(actor, "Ковка Некродермиса: Разборка",
    `${line(`${esc(actor.name)} (${choice.mod ? "поле −20" : "кузня +0"})`, a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">Добыто <b>+${choice.y} Ед. Живого Металла</b> (всего: <b>${st.livingMetal}</b>).</span>`
      : `<span class="roll-failure">Извлечь пригодный Живой Металл не удалось.</span>`}</div>`, [a.r]);
}

export async function toggleSignalMask(actor) {
  const st = hackState(actor);
  if (st.masked) {
    st.masked = false; await saveHack(actor, st);
    return post(actor, "Маскировка сигнала снята", `<div class="roll-outcome">Процесс (1) прекращён. Сломанный Резонанс снова заметен в Ноосфере.</div>`);
  }
  if (!await spendActionResource(actor, 1)) return;
  const rT = await rollTest(actor, "int", techUse(actor) - 10);
  const rL = await rollTest(actor, "int", necronLore(actor) - 10);
  const ok = rT.t.success && rL.t.success;
  if (ok) { st.masked = true; await saveHack(actor, st); }
  const lim = ch(actor, "int", "bonus");
  await post(actor, "Ноосферное Единение: Маскировка Сигнала",
    `${line("Tech-Use−10", rT)}${line("FL (Xenos: Necron)−10", rL)}<div class="roll-outcome">${ok
      ? `<span class="roll-success">Сигнатура Кузнеца и до <b>${lim}</b> Порабощённых замаскирована (<b>Процесс 1</b>): Сломанный Резонанс снят, 1/сцену гасит +1 тик Счётчика Пробуждения Гробницы.</span>`
      : `<span class="roll-failure">Провал маскировки! Активная Ноосфера может засечь подмену.</span>`}</div>`, [rT.r, rL.r]);
}

export async function runOverclock(actor) {
  const st = hackState(actor);
  if (!st.slaves.length) return ui.notifications.warn("Нет Порабощённых конструктов.");
  const cur = Number(actor.system?.fate?.value) || 0;
  if (cur < 1) return ui.notifications.warn("Недостаточно Очков Бесчестия/Судьбы (нужно 1).");
  const combatId = game.combat?.id || "-";
  const usedMap = st.overclocked || {};
  const slaveKey = (s, idx) => String(s?.id || s?.uuid || `${s?.name || "slave"}_${idx}`).replace(/\./g, "_");
  const avail = st.slaves.map((s, idx) => ({ slave: s, key: slaveKey(s, idx) }))
    .filter(({ slave, key }) => usedMap[key] !== combatId && (!slave?.name || usedMap[slave.name] !== combatId));
  if (!avail.length) return ui.notifications.warn("Все Порабощённые уже проходили Форсаж в этом бою.");
  const picked = avail.length === 1 ? avail[0] : await DialogV2().wait({
    window: { title: "Форсаж Порабощённого конструкта" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<p>1/бой, Свободное действие, 1 ОБ/ОС (есть: <b>${cur}</b>): <b>+20 WS, BS, S, A</b> до начала след. хода, затем <b>2d10 Структуры</b> и <b>Оглушение 1d5 Раундов</b>.</p>`,
    buttons: avail.map((entry, i) => ({ action: `s${i}`, label: entry.slave.name, callback: () => entry }))
  });
  if (!picked?.slave) return;
  await actor.update({ "system.fate.value": Math.max(0, cur - 1) });
  st.overclocked = { ...usedMap, [picked.key]: combatId };
  await saveHack(actor, st);
  await post(actor, `Форсаж конструкта: ${esc(picked.slave.name)}`,
    `<div class="roll-outcome"><span class="roll-success">${esc(picked.slave.name)} получает <b>+20 WS, BS, S, A</b> до начала следующего хода (1 ОБ/ОС). После этого — <b>2d10 Структуры</b> и <b>Оглушение 1d5 р.</b></span></div>`);
}

export async function runReconstruction(actor) {
  if (!await spendActionResource(actor, 1)) return;
  const ib = ch(actor, "int", "bonus");
  const a = await rollTest(actor, "int", techUse(actor));
  const tgt = targetActor() || actor;
  const rHeal = await new Roll(`1d5+${ib}`).evaluate();
  await post(actor, `Импульс Реконструкции → ${esc(tgt.name)}`,
    `${line(`${esc(actor.name)} (Полное, Tech-Use+0)`, a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">Восстановлено <b>${rHeal.total} Ран/Структуры</b> (1d5 + I.b) ИЛИ снят 1 Крит цели с Machine/Симбиозом (1/сцену на цель).</span>`
      : `<span class="roll-failure">Импульс рассеялся без эффекта.</span>`}</div>`, [a.r, rHeal]);
}

export async function runPhaseStep(actor) {
  if (!await spendActionResource(actor, 1)) return;
  const ib = ch(actor, "int", "bonus");
  const a = await rollTest(actor, "int", techUse(actor));
  await post(actor, "Фазовый Шаг",
    `${line(`${esc(actor.name)} (Полудействие, Tech-Use+0)`, a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">Перенос на <b>${ib} м</b> сквозь обычные стены до 2 м без Свободных Атак (блокируется Фазовыми Якорями / Ноктилитом).</span>`
      : `<span class="roll-failure">Фазовый перенос сорвался.</span>`}</div>`, [a.r]);
}

export async function runPhaseReflex(actor) {
  if (!await spendActionResource(actor, 2)) return;
  const half = Math.ceil(ch(actor, "int", "bonus") / 2);
  const a = await rollTest(actor, "int", techUse(actor) - 20);
  await post(actor, "Фазовый Рефлекс",
    `${line(`${esc(actor.name)} (Реакция, Tech-Use−20)`, a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">Одиночное попадание проходит сквозь Кузнеца (0 урона); сдвиг на <b>${half} м</b>.</span>`
      : `<span class="roll-failure">Фазовый сдвиг опоздал — атака попадает.</span>`}</div>`, [a.r]);
}

export async function runPhaseLock(actor) {
  const tgt = targetActor();
  if (!await spendActionResource(actor, 2)) return;
  const half = Math.ceil(ch(actor, "int", "bonus") / 2);
  const a = await rollTest(actor, "int", techUse(actor) - 20);
  if (!tgt) {
    return post(actor, "Фазовая Блокировка",
      `${line(`${esc(actor.name)} (Полное, Tech-Use−20)`, a)}<div class="roll-outcome">Встречный vs W/I цели в ${ch(actor, "int", "bonus") * 10} м: запрет фазирования и телепортации на <b>${half} р.</b></div>`, [a.r]);
  }
  const g = guard(tgt);
  const b = await rollTest(tgt, g.k, g.v);
  const win = a.t.success && (!b.t.success || a.s > b.s);
  await post(actor, `Фазовая Блокировка: ${esc(tgt.name)}`,
    `${line(esc(actor.name), a)}${line(`${esc(tgt.name)} (${g.label}+0)`, b)}<div class="roll-outcome">${win
      ? `<span class="roll-success">Фазирование и телепортация ${esc(tgt.name)} заблокированы на <b>${half} р.</b>!</span>`
      : `<span class="roll-failure">${esc(tgt.name)} сохраняет фазовую подвижность.</span>`}</div>`, [a.r, b.r]);
}

/** Узурпация Командования (Стадия 5, Liber Aeternum стр. 102: Полное, 2 Зар., TU −20 vs I+CR×3 / Command +10). */
export async function runSovereignOverride(actor) {
  if (!await spendActionResource(actor, 2)) return;
  const ib = ch(actor, "int", "bonus");
  const a = await rollTest(actor, "int", techUse(actor) - 20);
  await post(actor, "Узурпация Командования",
    `${line(`${esc(actor.name)} (Полное, Tech-Use−20, 2 Заряда)`, a)}<div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">Встречный vs I+CR×3 (Криптек) / Command+10 (Владыка) в <b>${ib * 10} м</b>: при победе подменяет Командный Протокол или отдаёт 1 ложный приказ до <b>${ib}</b> конструктам на 1 ход!</span>`
      : `<span class="roll-failure">Провал Узурпации — отдача матрицы <b>1d10 E</b> и <b>−1 Нодальный Заряд</b>!</span>`}</div>`, [a.r]);
}

/** Применение одного из 9 Общих Таинств Некрокузнеца (dual S4/S5, стр. 101). */
export async function castNecrosmithRite(actor, riteId) {
  const rite = NECROSMITH_RITES.find(r => r.id === riteId);
  if (!rite) return;
  const stg = necroStage(actor);
  if (stg < 4) return ui.notifications.warn("Похищенные Таинства открываются со Стадии 4.");
  if (stg === 4 && rite.cr > 2) return ui.notifications.warn(`Таинство CR ${rite.cr} доступно только со Стадии 5.`);
  const isS5 = stg >= 5;
  const costNum = Math.max(1, Number((isS5 ? rite.costS5 : rite.costS4).match(/\d+/)?.[0]) || 1);
  if (!await spendActionResource(actor, isS5 ? costNum : 1)) return;

  const baseMod = isS5 ? 9 : -10; // S5: +3×CR (CR 3 = +9); S4: TU −10 (или −20 для CR 2)
  const a = await rollTest(actor, "int", techUse(actor) + baseMod);
  await post(actor, `Таинство: ${esc(rite.name)}`,
    `${line(`${esc(actor.name)} (${isS5 ? rite.testS5 : rite.testS4})`, a)}
     <div class="roll-damage-meta">${esc(rite.action)} · ${esc(rite.range)} · Цена: ${esc(isS5 ? rite.costS5 : rite.costS4)}</div>
     <div class="roll-outcome">${a.t.success
      ? `<span class="roll-success">Таинство проявлено (${a.t.deg} ст.)!</span><div>${esc(rite.desc)}</div>`
      : `<span class="roll-failure">Провал (${a.t.deg} ст.).${a.r.total >= 96 ? " Малая Перегрузка Матрицы!" : ""}</span>`}</div>`,
    [a.r]);
}

/** Притворство Некрокузнеца (Стадия 4+, стр. 102). */
export async function castNecrosmithPretense(actor) {
  const stg = necroStage(actor);
  const ib = Math.max(1, ch(actor, "int", "bonus"));
  const maxPr = Math.min(ib, stg >= 5 ? 6 : 5);
  const res = await DialogV2().prompt({
    window: { title: "Притворство (Телекинез / Техномантия)" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="ncr-dlg">
      <p class="ncr-hint">${esc(CRYPTEK_PRETENSE.req)}<br/>${esc(CRYPTEK_PRETENSE.bprScale)}</p>
      <div class="ncr-row"><label>Название силы</label><input name="power" placeholder="Напр. Телекинетический щит / Машинное проклятие"/></div>
      <div class="ncr-row"><label>Эффективный ePR (1–${maxPr})</label><input name="epr" type="number" min="1" max="${maxPr}" value="${Math.min(2, maxPr)}"/></div>
      <p class="ncr-hint">Тест: ${esc(CRYPTEK_PRETENSE.test)} · Цена: ${stg >= 5 ? esc(CRYPTEK_PRETENSE.costS5) : esc(CRYPTEK_PRETENSE.costS4)}</p>
    </div>`,
    ok: { label: "Симулировать", callback: (_e, btn) => Object.fromEntries(new FormData(btn.form)) }
  });
  if (!res) return;
  const epr = Math.max(1, Math.min(maxPr, Number(res.epr) || 1));
  const powerName = String(res.power || "Притворство").trim();
  const cost = stg >= 5 ? Math.ceil(epr / 2) : 1;
  if (!await spendActionResource(actor, cost)) return;
  const a = await rollTest(actor, "int", techUse(actor) - epr * 5);
  const overload = a.r.total >= 96;
  if (overload) await actor.update({ "system.insanity.value": (Number(actor.system?.insanity?.value) || 0) + 1 });
  await post(actor, `Притворство: ${esc(powerName)} (ePR ${epr})`,
    `${line(`${esc(actor.name)} (Tech-Use − ${epr * 5})`, a)}
     <div class="roll-outcome">${overload
      ? `<span class="roll-failure">ПЕРЕГРУЗКА (96–00)! 1d10 E (Pen 4) в торс, +1 Безумие, блок на 1d5 р.</span>`
      : a.t.success
        ? `<span class="roll-success">«${esc(powerName)}» воспроизведено на ePR ${epr} (${a.t.deg} ст.) без Варпа!</span>`
        : `<span class="roll-failure">Провал симуляции (${a.t.deg} ст.).</span>`}</div>`,
    [a.r]);
}

export function wireNecrosmithConsole(on, actor) {
  on('[data-ncr="stage-up"]',        () => necroStep(actor, 1));
  on('[data-ncr="stage-dn"]',        () => necroStep(actor, -1));
  on('[data-ncr="necro-protocol"]',  () => runBrokenProtocol(actor));
  on('[data-ncr="hack-done"]',       (d) => finishBrokenProtocol(actor, d.i));
  on('[data-ncr="hack-drop"]',       (d) => dropHacking(actor, d.i));
  on('[data-ncr="slave-tap"]',       (d) => toggleSlavePowerTap(actor, d.i));
  on('[data-ncr="slave-del"]',       (d) => releaseSlave(actor, d.i));
  on('[data-ncr="lm-delta"]',        (d) => deltaLivingMetal(actor, d.d));
  on('[data-ncr="lm-field"]',        () => runFieldSalvage(actor));
  on('[data-ncr="lm-salvage"]',      () => runSalvage(actor));
  on('[data-ncr="necro-mask"]',      () => toggleSignalMask(actor));
  on('[data-ncr="necro-overclock"]', () => runOverclock(actor));
  on('[data-ncr="necro-recon"]',     () => runReconstruction(actor));
  on('[data-ncr="necro-pstep"]',     () => runPhaseStep(actor));
  on('[data-ncr="necro-preflex"]',   () => runPhaseReflex(actor));
  on('[data-ncr="necro-plock"]',     () => runPhaseLock(actor));
  on('[data-ncr="necro-sovereign"]', () => runSovereignOverride(actor));
  on('[data-ncr="rite-cast"]',       (d) => castNecrosmithRite(actor, d.id));
  on('[data-ncr="pretense-cast"]',   () => castNecrosmithPretense(actor));
  on('[data-ncr="s5-nodal-regen"]',  async () => {
    const st = hackState(actor);
    st.nodalSpent = Math.max(0, st.nodalSpent - 6);
    await saveHack(actor, st);
    ui.notifications.info(`${actor.name}: Нодальный Реактор +6 Зарядов.`);
  });
}
