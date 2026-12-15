// module/nightlords/tab-actions.mjs
// Интерактивные действия и диалоги вкладки «НОЧЬ» (Liber Noctis):
// Происхождение, Кровавое Крещение, Варп-Рывок, Убить Свет, Видения, Приговоры, Стадии Некрокузнеца.

import {
  SYS, LIGHT, nlFlags, setNl, hasTalent, isCloaked,
  nlPath, sceneState, nightOp, esc
} from "./core.mjs";
import { nightCard } from "./boot.mjs";
import { nlOrigin, originsFor, originByRoll, originTraitData } from "./chargen.mjs";
import { sceneKey } from "./tab-render.mjs";

const DialogV2 = () => foundry.applications.api.DialogV2;
const LIGHT_ORDER = ["bright", "normal", "dim", "dark"];

export const sayNight = (actor, title, body, extra = "") =>
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: nightCard(title, body, extra) });

export const infName = (actor) => nlPath(actor) === "loyal" ? "Влияние" : "Бесчестие";

export async function infDelta(actor, d) {
  const inf = actor.system?.characteristics?.inf || {};
  return actor.update({ "system.characteristics.inf.base": Math.max(0, (Number(inf.base) || 0) + d) });
}

export async function pickOrigin(actor) {
  const cloaked = isCloaked(actor), list = originsFor(cloaked), cur = nlFlags(actor).origin;
  const key = await DialogV2().wait({
    window: { title: cloaked ? "Путь во тьму" : "Происхождение", icon: "fa-solid fa-location-dot" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="nlw-dlg"><div class="nlw-list">${list.map(o => `<label class="nlw-act"><input type="radio" name="nlo" value="${o.key}" ${o.key === cur ? "checked" : ""}/>
      <b>${esc(o.roll)} · ${esc(o.name)}</b><span>${esc(o.text)}</span></label>`).join("")}</div></div>`,
    buttons: [
      { action: "roll", label: "Бросить d10", icon: "fa-solid fa-dice-d10", callback: () => "roll" },
      { action: "ok", label: "Выбрать", icon: "fa-solid fa-check", default: true, callback: (ev, btn) => btn.form.elements.nlo?.value || null }
    ]
  });
  if (!key) return;
  let o = nlOrigin(key);
  if (key === "roll") {
    const r = await new Roll("1d10").evaluate();
    o = originByRoll(list, r.total);
    await r.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${cloaked ? "Путь во тьму" : "Происхождение"}: ${o?.name || "—"}` });
  }
  if (!o) return;
  const old = actor.items.filter(i => i.getFlag(SYS, "nlOrigin"));
  if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(i => i.id));
  await actor.createEmbeddedDocuments("Item", [originTraitData(o)]);
  await setNl(actor, { origin: o.key });
  ui.notifications.info(`«${o.name}»: черта с прибавками выдана. Навыки и таланты Происхождения добавьте в РАЗВИТИИ.`);
}

export async function baptize(actor, viaSentence = "") {
  const ok = await DialogV2().confirm({
    window: { title: "Кровавое Крещение" }, classes: ["warhammer-dbc"],
    content: `<p>${viaSentence ? `Приговор «${esc(viaSentence)}» исполнен на глазах Когтя?` : "Приёмный Сын исполнил первый Приговор на глазах Когтя или казнил бывшего брата из прежнего Легиона?"}</p><p>Штраф трейта «Приёмный Сын» пропадает, персонаж получает <b>+1 Inf</b>.</p>`
  });
  if (!ok) return;
  await setNl(actor, { baptized: true });
  await infDelta(actor, 1);
  sayNight(actor, "Кровавое Крещение", `${esc(actor.name)} больше не чужак: Коготь впервые называет его по-нострамски. <b>+1 Inf</b>, штраф к Charm и Command с сынами Нострамо снят.`);
}

export async function warpBlink(actor) {
  const key = sceneKey(actor, "blink"), n = sceneState().used.filter(u => u === key).length;
  if (!(await nightOp({ usedPush: key }))) return;
  const reach = (Number(actor.system?.characteristics?.ag?.bonus) || 0) * 3;
  if (!n) return sayNight(actor, "Варп-Рывок", `${esc(actor.name)} Полудействием ныряет в тень и выходит в пределах <b>${reach} м</b> (без Свободных Атак). Если цель первой рукопашной атаки не замечала его до Рывка — <b>+20 и нельзя Избегать</b> (в 1-м Раунде — Врасплох).`);
  const { evalTest, testOpts } = await import("../helpers/test.mjs");
  const target = Number(actor.system?.characteristics?.wp?.total) || 0;
  const roll = await new Roll("1d100").evaluate();
  const t = evalTest(roll.total, target, testOpts(actor, "wp"));
  const rolls = [roll];
  let scatter = "";
  if (!t.success) {
    await actor.update({ "system.corruption.value": (Number(actor.system.corruption?.value) || 0) + 1 });
    const sc = await new Roll("1d5").evaluate();
    rolls.push(sc);
    scatter = ` и смещение на <b>${sc.total} м</b>`;
  }
  ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), rolls,
    content: nightCard(`Варп-Рывок №${n + 1}`,
      `Выход в пределах <b>${reach} м</b>. W+0 → Предел <b>${target}</b>, бросок <b>${roll.total}</b>: ${t.success ? `<span class="ok">Варп отпустил</span>` : `<span class="bad">Варп взял своё — <b>+1 Порча</b>${scatter}</span>`}`)
  });
}

export async function killTheLight(actor) {
  const mode = await DialogV2().wait({
    window: { title: "Убить Свет", icon: "fa-solid fa-lightbulb" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: "<p>Выберите способ погасить свет (Liber Noctis, гл. IV):</p>",
    buttons: [
      { action: "bs", label: "Выстрел по фонарю (BS+10)", default: true },
      { action: "tech", label: "Перерубить щиток (Tech-Use+0)" }
    ]
  });
  if (!mode) return;
  const { evalTest, testOpts } = await import("../helpers/test.mjs");
  const isTech = mode === "tech";
  const rawTech = actor.system?.skills?.techUse?.total;
  const techFallback = (Number(actor.system?.characteristics?.int?.total) || 0) - 20;
  const techTarget = rawTech !== undefined && rawTech !== null && rawTech !== "" && typeof rawTech !== "boolean" && Number.isFinite(Number(rawTech))
    ? Number(rawTech)
    : techFallback;
  const target = isTech ? techTarget : ((Number(actor.system?.characteristics?.bs?.total) || 0) + 10);
  const label = isTech ? "Tech-Use+0" : "BS+10";
  const roll = await new Roll("1d100").evaluate();
  const t = evalTest(roll.total, target, testOpts(actor, isTech ? "int" : "bs"));
  const cur = sceneState().light, next = LIGHT_ORDER[Math.min(LIGHT_ORDER.length - 1, LIGHT_ORDER.indexOf(cur) + 1)];
  let applied = false;
  if (t.success) {
    applied = Boolean(await nightOp({ light: next, reason: `Убить Свет (${actor.name}): ${LIGHT[next].label}`, logAlways: true }));
  }
  ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll],
    content: nightCard("Убить Свет",
      `${label} → Предел <b>${target}</b>, бросок <b>${roll.total}</b>: ${t.success
        ? (applied
          ? `<span class="ok">свет гаснет — ${LIGHT[cur]?.label || cur} → <b>${LIGHT[next].label}</b></span>`
          : `<span class="ok">успех</span> (смена освещения ожидает активного ГМа)`)
        : `<span class="bad">промах, свет горит</span>`}`)
  });
}

export async function rollVision(actor, NL) {
  const twice = hasTalent(actor, "Father's Sight");
  const rolls = [await new Roll("1d20").evaluate(), ...(twice ? [await new Roll("1d20").evaluate()] : [])];
  const vs = rolls.map(r => NL.visions.find(x => x.roll === r.total) || NL.visions[0]);
  let pick = 0;
  if (twice) {
    const choice = await DialogV2().wait({
      window: { title: "Взгляд Отца" }, classes: ["warhammer-dbc"], rejectClose: false,
      content: `<p>Выберите видение. Второе ГМ держит в тайне.</p>`,
      buttons: vs.map((v, i) => ({ action: `v${i}`, label: `${v.roll}. ${v.name}`, callback: () => i }))
    });
    if (choice == null || typeof choice !== "number") return;
    pick = choice;
  }
  const v = vs[pick];
  await setNl(actor, { vision: { roll: v.roll, spent: false, at: Date.now() } });
  const gm = ChatMessage.getWhisperRecipients("GM").map(u => u.id);
  ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), rolls: [rolls[pick]], whisper: [...gm, game.user.id],
    content: nightCard(`Видение: ${v.name}`, `<b>${v.roll}</b> — ${esc(v.text)}`)
  });
  if (twice) {
    const o = vs[1 - pick];
    ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }), whisper: gm,
      content: nightCard(`Тайное видение ${actor.name}: ${o.name}`, `<b>${o.roll}</b> — ${esc(o.text)}<br><i>Взгляд Отца: ГМ может однажды обратить его в правду.</i>`)
    });
  }
}

export async function newSentence(actor) {
  const tok = [...game.user.targets][0], tgt = tok?.actor;
  const inf = Number(tgt?.system?.characteristics?.inf?.total) || 0;
  const herald = hasTalent(actor, "Herald of Judgement"), minInf = herald ? 10 : 20;
  const res = await DialogV2().prompt({
    window: { title: "Вынести Приговор", icon: "fa-solid fa-gavel" }, classes: ["warhammer-dbc"], rejectClose: false,
    content: `<div class="nlw-dlg">
      <div class="nlw-row"><label>Цель</label><input name="target" value="${esc(tgt?.name || "")}" placeholder="Имя (или выберите цель токеном)"/></div>
      ${tgt && inf < minInf ? `<p class="nlw-warn">У цели Inf ${inf}: казнь безымянного Приговором не считается (нужно Inf ${minInf}+).</p>` : ""}
      <div class="nlw-row"><label>Преступление</label><input name="crime"/></div>
      <div class="nlw-row"><label>Способ казни</label><input name="method"/></div>
      <label class="nlw-chk"><input type="checkbox" name="announce" checked/> Огласить в чат (цель должна узнать о Приговоре)</label></div>`,
    ok: { label: "Вынести", callback: (ev, btn) => Object.fromEntries(new FormData(btn.form)) }
  });
  if (!res?.target) return;
  const s = {
    id: foundry.utils.randomID(), target: res.target.trim(), crime: res.crime, method: res.method, status: "open",
    actorUuid: tgt && tgt.name === res.target.trim() ? tgt.uuid : "",
    tokenUuid: tok && tgt?.name === res.target.trim() ? tok.document.uuid : ""
  };
  await setNl(actor, { sentences: [...nlFlags(actor).sentences, s] });
  if (res.announce) sayNight(actor, `Приговор: ${s.target}`,
    `<i>Преступление:</i> ${esc(s.crime || "известно цели")}. <i>Казнь:</i> ${esc(s.method || "смерть")}.<br>Атаки ${esc(actor.name)} по цели <b>+10</b>; цель получает <b>−10</b> к тестам Страха перед Повелителями Ночи.${herald ? "<br>Глас Приговора: цель сразу проходит <b>тест Страха (1)</b>." : ""}`);
}

const _closingSentences = new Set();

export async function closeSentence(actor, id, done) {
  const lockKey = `${actor?.uuid || actor?.id || ""}:${id}`;
  if (_closingSentences.has(lockKey)) return;
  _closingSentences.add(lockKey);
  try {
    const list = foundry.utils.deepClone(nlFlags(actor).sentences), s = list.find(x => x.id === id);
    if (!s || s.status !== "open") return;
    s.status = done ? "done" : "failed";
    await setNl(actor, { sentences: list });
    const vision7 = done && nlFlags(actor).vision?.roll === 7 && !nlFlags(actor).vision?.spent;
    const infGain = done ? (vision7 ? 2 : 1) : -1;
    await infDelta(actor, infGain);
    if (vision7) await setNl(actor, { vision: { ...nlFlags(actor).vision, spent: true } });
    if (!done) return sayNight(actor, "Приговор провален", `${esc(s.target)} ускользнул от суда. ${esc(actor.name)}: <b>−1 ${infName(actor)}</b>.`);
    await nightOp({ terror: 3, reason: `Приговор исполнен: ${s.target}` });
    const renegade = nlPath(actor) === "renegade";
    const ipSrc = [hasTalent(actor, "Executioner's Promise") && "Обещание Палача", renegade && "Путь Ренегата"].filter(Boolean);
    let extra = "";
    if (ipSrc.length) {
      const max = Math.max(0, Number(actor.system.fate?.max) || 0), cur = Number(actor.system.fate?.value) || 0;
      const next = Math.min(max, cur + ipSrc.length);
      if (next > cur) await actor.update({ "system.fate.value": next });
      extra = ` ${ipSrc.join(" и ")}: <b>+${ipSrc.length} Очк${ipSrc.length > 1 ? "а" : "о"} Бесчестия</b>${renegade ? " (Ренегат — если преступление было настоящим, решает ГМ)" : ""}.`;
    }
    sayNight(actor, "Приговор исполнен", `${esc(s.target)} казнён: ${esc(s.method || "как обещано")}. ${esc(actor.name)}: <b>+${infGain} ${infName(actor)}</b>${vision7 ? " (Видение «Голос отца»)" : ""}, сцена: <b>+3 Ужаса</b>.${extra}`);
    if (isCloaked(actor) && !nlFlags(actor).baptized) baptize(actor, s.target);
  } finally {
    _closingSentences.delete(lockKey);
  }
}

export async function necroStep(actor, NL, d) {
  const cur = Number(nlFlags(actor).necroStage) || 0, next = Math.max(0, Math.min(5, cur + d));
  if (next === cur) return;
  const { NL_NECRO_GRANTS } = await import("../constants/nightlords-library.mjs");
  if (d > 0) {
    const s = NL.necroStages[next];
    const infT = Number(actor.system?.characteristics?.inf?.total) || 0;
    const ok = await DialogV2().confirm({
      window: { title: `Стадия ${next}: ${s.name}` }, classes: ["warhammer-dbc"],
      content: `<p><b>Стоимость:</b> ${s.xp} xp.</p><p><b>Требования:</b> ${esc(s.req)}${s.inf && infT < s.inf ? ` <span class="nlw-warn">(у персонажа Inf ${infT})</span>` : ""}</p><p><b>Образец:</b> ${esc(s.sample)}</p><p><b>Даёт:</b> ${esc(s.gain)}</p><p><b>Пустая Оболочка (Изъян):</b> +1d5 Безумия${next === 3 || next === 5 ? ", −1 к максимуму Очков Бесчестия/Судьбы (минимум 1)" : ""}.</p><p class="nlw-hint">Черты Стадии (Machine, Unnatural, новые трейты) выдаются автоматически. Опыт спишите во вкладке РАЗВИТИЕ.</p>`
    });
    if (!ok) return;
    const add = (NL_NECRO_GRANTS[next] || []).filter(t => !actor.items.some(i => i.name === t.name))
      .map(({ folder, folderParent, ...data }) => ({ ...data, flags: { [SYS]: { nlNecro: next } } })); // eslint-disable-line no-unused-vars
    if (add.length) await actor.createEmbeddedDocuments("Item", add);
    const insRoll = await new Roll("1d5").evaluate();
    const upd = { "system.insanity.value": (Number(actor.system?.insanity?.value) || 0) + insRoll.total };
    if (next === 3 || next === 5) {
      const curMod = Number(actor.getFlag?.(SYS, "fateMaxMod")) || 0;
      const fMax = Number(actor.system?.fate?.max) || 1;
      const newMax = Math.max(1, fMax - 1);
      upd[`flags.${SYS}.fateMaxMod`] = curMod - 1;
      if ((Number(actor.system?.fate?.value) || 0) > newMax) upd["system.fate.value"] = newMax;
    }
    await actor.update(upd);
    ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }), rolls: [insRoll],
      content: nightCard(`Стадия ${next}: ${s.name}`,
        `${esc(actor.name)} проходит Стадию ${next}. <b>Пустая Оболочка:</b> +${insRoll.total} Безумия${next === 3 || next === 5 ? ", максимум Очков Бесчестия/Судьбы −1 (минимум 1)" : ""}.`)
    });
  } else {
    const names = new Set((NL_NECRO_GRANTS[cur] || []).map(t => t.name));
    const gone = actor.items.filter(i => Number(i.getFlag(SYS, "nlNecro")) === cur || (names.has(i.name) && i.type === "trait" && !i.getFlag(SYS, "nlNecro")));
    if (gone.length) await actor.deleteEmbeddedDocuments("Item", gone.map(i => i.id));
    if (cur === 3 || cur === 5) {
      const curMod = Number(actor.getFlag?.(SYS, "fateMaxMod")) || 0;
      if (curMod < 0) await actor.update({ [`flags.${SYS}.fateMaxMod`]: curMod + 1 });
    }
  }
  await setNl(actor, { necroStage: next });
}
