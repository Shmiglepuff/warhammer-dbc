// module/apps/gm-console/quick-actions.mjs
// Быстрые действия ГМа «в 1 клик» для warhammer-dbc:
//  1. Импровизированный NPC 40k (имя, голос, мотив, секрет + спавн токена)
//  2. Стол Лута (трофеи с побеждённых токенов с атомарным lockKey + serialKey — 0 дюпов)
//  3. Живой Запрос Проверки 1d100 (интерактивная таблица прогресса + Zero-Trust verifyCheckMessage)

import {
  SYS, esc, safeImg, signedMod, plural, refuse, randomId, DIFFICULTY_SCALE_40K
} from "./util.mjs";
import {
  asGM, registerGMHandler, resolveActor, userOwnsAny, findRecentMessage, notifyUser, doneKey
} from "./sockets.mjs";
import { registerChatAction } from "./chat-actions.mjs";
import { postSimpleCard } from "./cards.mjs";
import {
  getPartyActors, getSkillsList, rollSkillCheck, verifyCheckMessage,
  extractLootFromActor, createImprovNpc, IMPROV_TIERS_40K, rollBuiltin40kTable
} from "./adapter.mjs";

const VOICES_40K = [
  "Скрипучий вокс-имплант, обрывает окончания слов",
  "Шепчет торопливо, нервно озираясь на сервиторов",
  "Хриплый бас ветерана, пахнет прометием и лхо",
  "Холодный бюрократический тон Администратума",
  "Говорит с фанатичным придыханием, теребит аквилу",
  "Слащавая усмешка дельца нижнего улья",
  "Механическая монотонность бинарного канта",
  "Нервно кашляет, прячет обожжённую левую кисть"
];

const MOTIVES_40K = [
  "Срочно раздобыть пропуск в верхние шпили",
  "Погасить долг перед картелем до конца цикла",
  "Скрыть еретическую находку от Арбитес",
  "Выслужиться перед инквизитором или магосом",
  "Выжить в грядущей зачистке сектора",
  "Передать зашифрованный инфопланшет связному"
];

const SECRETS_40K = [
  "Работает информатором враждебной фракции",
  "Носит под одеждой клеймо культа или ксено-артефакт",
  "Свидетель убийства, совершённого влиятельным лордом",
  "Знает тайный проход через вентиляционные шахты",
  "На самом деле — дезертир Имперской Гвардии",
  "Заражён скрытой порчей и боится проверки псайкера"
];

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* -------------------------------------------------------------------------- */
/*  1. Импровизированный NPC 40k                                              */
/* -------------------------------------------------------------------------- */

export async function postImprovNpcCard({ faction = "Еретики", tier = "trooper", role = "ranged", name = "" } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Только для ГМа.");
  const tierCfg = IMPROV_TIERS_40K[tier] || IMPROV_TIERS_40K.trooper;
  const gen = name || (await rollBuiltin40kTable("name40k", { silent: true }))?.title || "Неизвестный";
  const bp = {
    name: gen,
    faction,
    tier,
    tierLabel: tierCfg.label,
    role,
    voice: pick(VOICES_40K),
    motive: pick(MOTIVES_40K),
    secret: pick(SECRETS_40K),
    wounds: tierCfg.wounds,
    armor: tierCfg.armor,
    stat: tierCfg.stat
  };

  const body = `<div class="gmc-qnpc">
    <div><b>Профиль:</b> ${esc(bp.faction)} · ${esc(bp.tierLabel)} · Статы ~${bp.stat}, Раны ${bp.wounds}, Броня ${bp.armor}</div>
    <div><b>Голос / манера:</b> ${esc(bp.voice)}</div>
    <div><b>Мотив:</b> ${esc(bp.motive)}</div>
    <div><b>Секрет:</b> ${esc(bp.secret)}</div>
    <div class="gmc-card-actions gmc-gm-only">
      <button type="button" class="gmc-btn-mini" data-gmc-act="quickNpcSpawn"><i class="fa-solid fa-chess-pawn"></i> Токен на сцену</button>
      <button type="button" class="gmc-btn-mini" data-gmc-act="quickNpcReroll"><i class="fa-solid fa-dice"></i> Ещё</button>
    </div>
  </div>`;

  return postSimpleCard(null, bp.name, body, {
    subtitle: "Импровизированный NPC 40k",
    icon: "fa-solid fa-bolt",
    messageMode: "gm",
    flags: { gmcImprovNpc: bp }
  });
}

export async function openImprovNpcDialog({ faction = "Еретики", tier = "trooper", role = "ranged" } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Только для ГМа.");
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const tierOpts = Object.entries(IMPROV_TIERS_40K)
    .map(([k, v]) => `<option value="${esc(k)}"${k === tier ? " selected" : ""}>${esc(v.label)}</option>`).join("");
  const data = await DialogV2.prompt({
    window: { title: "⚡ Импровизированный NPC 40k" },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label class="gmc-span2"><span>Имя (пусто — случайное готик-имя)</span><input type="text" name="name" placeholder="Случайное имя…"></label>
      <label><span>Фракция / принадлежность</span><input type="text" name="faction" value="${esc(faction)}"></label>
      <label><span>Тир угрозы</span><select name="tier">${tierOpts}</select></label>
      <label><span>Боевая роль</span><select name="role"><option value="ranged"${role === "ranged" ? " selected" : ""}>Стрелок (BS+)</option><option value="melee"${role === "melee" ? " selected" : ""}>Ближний бой (WS+)</option></select></label>
      <label><span>Действие</span><select name="mode"><option value="card">Карточка ГМу в чат (с кнопкой спавна)</option><option value="spawn">Сразу создать актёра и токен на сцене</option></select></label>
    </div>`,
    ok: {
      label: "Создать",
      callback: (_e, btn) => ({
        name: btn.form.elements.name.value.trim(),
        faction: btn.form.elements.faction.value.trim() || "Еретики",
        tier: btn.form.elements.tier.value,
        role: btn.form.elements.role.value,
        mode: btn.form.elements.mode.value
      })
    },
    rejectClose: false
  });
  if (!data) return null;
  if (data.mode === "spawn") {
    const actor = await createImprovNpc({ name: data.name, faction: data.faction, tier: data.tier, role: data.role, placeToken: true });
    if (actor) globalThis.ui?.notifications?.info?.(`NPC «${actor.name}» создан и выставлен на сцену.`);
    return actor;
  }
  return postImprovNpcCard(data);
}

registerChatAction("quickNpcSpawn", async (message, button) => {
  if (!globalThis.game?.user?.isGM) return;
  const bp = message?.flags?.[SYS]?.gmcImprovNpc;
  if (!bp) return;
  const actor = await createImprovNpc({ name: bp.name, faction: bp.faction, tier: bp.tier, role: bp.role, placeToken: true });
  if (actor) {
    button.dataset.done = "1";
    button.disabled = true;
    button.innerHTML = `<i class="fa-solid fa-check"></i> На сцене`;
    globalThis.ui?.notifications?.info?.(`Токен «${actor.name}» выставлен на сцену.`);
  }
});

registerChatAction("quickNpcReroll", async (message) => {
  if (!globalThis.game?.user?.isGM) return;
  const bp = message?.flags?.[SYS]?.gmcImprovNpc || {};
  await postImprovNpcCard({ faction: bp.faction || "Еретики", tier: bp.tier || "trooper", role: bp.role || "ranged" });
});

/* -------------------------------------------------------------------------- */
/*  2. Стол Лута (атомарная раздача трофеев с lockKey + serialKey)            */
/* -------------------------------------------------------------------------- */

function renderTableLootHtml(state) {
  const rows = (state.items || []).map((it, idx) => {
    const claimed = Boolean(it.claimedBy);
    return `<div class="gmc-row" style="display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.08)">
      <img src="${esc(safeImg(it.img))}" alt="" width="24" height="24" style="border-radius:2px;object-fit:cover">
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
        <b>${esc(it.name)}</b>${it.qty > 1 ? ` ×${it.qty}` : ""}
      </span>
      ${claimed
        ? `<span class="gmc-small">✓ ${esc(it.claimedByName || "Забрано")}</span>`
        : `<button type="button" class="gmc-btn-mini" data-gmc-act="claimTableLootItem" data-item-idx="${idx}"><i class="fa-solid fa-hand"></i> Забрать</button>`}
    </div>`;
  }).join("");

  const hasFree = (state.items || []).some(it => !it.claimedBy);
  return `<div class="gmc-tloot">
    ${state.note ? `<p class="gmc-muted" style="margin-bottom:6px">${esc(state.note)}</p>` : ""}
    ${rows || `<p class="gmc-muted">Трофеев нет.</p>`}
    ${hasFree ? `<div class="gmc-card-actions gmc-gm-only"><button type="button" class="gmc-btn-mini" data-gmc-act="distributeAllTableLoot"><i class="fa-solid fa-users"></i> Раздать остаток партии</button></div>` : `<p class="gmc-small" style="margin-top:6px">Все трофеи разобраны.</p>`}
  </div>`;
}

export async function postTableLoot({ title = "Трофеи на столе", note = "", items = [] } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Только для ГМа.");
  if (!items.length) return refuse("Нет предметов для выкладки на стол.");
  const state = {
    title,
    note,
    items: items.map(it => ({ ...it, claimedBy: "", claimedByName: "" }))
  };
  return postSimpleCard(null, title, renderTableLootHtml(state), {
    subtitle: `Предметов: ${state.items.length}`,
    icon: "fa-solid fa-box-open",
    messageMode: "public",
    flags: { gmcTableLoot: state }
  });
}

export async function openTableLootDialog() {
  if (!globalThis.game?.user?.isGM) return refuse("Только для ГМа.");
  const selected = (globalThis.canvas?.tokens?.controlled ?? []).map(t => t.actor).filter(Boolean);
  const defeated = !selected.length
    ? [...(globalThis.game?.combat?.combatants ?? [])].filter(c => c.isDefeated && c.actor && !c.actor.hasPlayerOwner).map(c => c.actor)
    : [];
  const sources = selected.length ? selected : defeated;
  const collected = [];
  for (const a of sources) collected.push(...extractLootFromActor(a));

  if (!collected.length) {
    return refuse("Выделите токены (или победите врагов в бою) с переносимым снаряжением для сбора трофеев.");
  }

  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const listHtml = collected.map((it, i) => `
    <label class="gmc-st-pick">
      <input type="checkbox" name="pick" value="${i}" checked>
      <img src="${esc(safeImg(it.img))}" alt="" width="20" height="20">
      <span>${esc(it.name)}${it.qty > 1 ? ` ×${it.qty}` : ""}</span>
    </label>`).join("");

  const res = await DialogV2.prompt({
    window: { title: `Стол Лута (${collected.length} предм.)` },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label class="gmc-span2"><span>Заголовок карточки</span><input type="text" name="title" value="Трофеи с поля боя"></label>
      <label class="gmc-span2"><span>Заметка</span><input type="text" name="note" placeholder="Снято с поверженных врагов…"></label>
      <div class="gmc-span2 gmc-st-grid">${listHtml}</div>
    </div>`,
    ok: {
      label: "Выложить в чат",
      callback: (_e, btn) => {
        const idxs = [...btn.form.querySelectorAll("input[name='pick']:checked")].map(x => Number(x.value));
        return {
          title: btn.form.elements.title.value.trim() || "Трофеи на столе",
          note: btn.form.elements.note.value.trim(),
          items: idxs.map(i => collected[i]).filter(Boolean)
        };
      }
    },
    rejectClose: false
  });
  if (!res || !res.items.length) return null;
  return postTableLoot(res);
}

// Атомарный серверный обработчик забора трофея (lockKey + serialKey защищают от дюпа!)
registerGMHandler("tableLootClaim", async ({ messageId, itemIdx, targetActorUuid, distributeAll = false } = {}, userId) => {
  const msg = globalThis.game?.messages?.get?.(messageId);
  const state = msg?.flags?.[SYS]?.gmcTableLoot;
  if (!msg || !state || !Array.isArray(state.items)) return { ok: false };

  const caller = globalThis.game?.users?.get?.(userId);
  if (!caller) return { ok: false };

  const nextState = globalThis.foundry.utils.deepClone(state);
  if (distributeAll) {
    if (!caller.isGM) return { ok: false };
    const party = getPartyActors();
    if (!party.length) return { ok: false };
    const byRecipient = new Map();
    let pi = 0;
    for (const it of nextState.items) {
      if (it.claimedBy) continue;
      const recipient = party[pi % party.length];
      pi++;
      if (it.itemData) {
        let arr = byRecipient.get(recipient);
        if (!arr) { arr = []; byRecipient.set(recipient, arr); }
        arr.push(it.itemData);
      }
      it.claimedBy = recipient.uuid;
      it.claimedByName = recipient.name;
    }
    if (byRecipient.size) {
      await Promise.all([...byRecipient.entries()].map(([rec, list]) => rec.createEmbeddedDocuments("Item", list)));
    }
  } else {
    const it = nextState.items[itemIdx];
    if (!it || it.claimedBy) {
      notifyUser(userId, "Этот предмет уже кто-то забрал!", "warn");
      return { ok: false };
    }
    const actor = resolveActor(targetActorUuid) || caller.character || getPartyActors().find(a => a.testUserPermission?.(caller, "OWNER"));
    if (!actor || !userOwnsAny(userId, actor)) {
      notifyUser(userId, "Не найден ваш персонаж для получения трофея.", "warn");
      return { ok: false };
    }
    if (it.itemData) await actor.createEmbeddedDocuments("Item", [it.itemData]);
    it.claimedBy = actor.uuid;
    it.claimedByName = actor.name;
  }

  const content = `<div class="wh-roll-result gmc-card"><header class="gmc-card-head"><span class="gmc-card-ico"><i class="fa-solid fa-box-open" aria-hidden="true"></i></span><div class="gmc-card-ident"><span class="gmc-card-title">${esc(nextState.title)}</span><span class="gmc-card-sub">Предметов: ${nextState.items.length}</span></div></header><div class="gmc-card-body">${renderTableLootHtml(nextState)}</div></div>`;
  await msg.update({ content, [`flags.${SYS}.gmcTableLoot`]: nextState });
  return { ok: true };
}, {
  auth: "active",
  queueGroup: "tableLoot",
  serialKey: ({ messageId }) => messageId || null,
  lockGroup: "tableLootItem",
  lockKey: ({ messageId, itemIdx, distributeAll }) => messageId ? `${messageId}:${distributeAll ? "ALL" : itemIdx}` : null
});

registerChatAction("claimTableLootItem", async (message, button) => {
  const itemIdx = Number(button.dataset.itemIdx);
  const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).find(t => t?.actor?.isOwner)?.actor;
  const actor = ctrl || globalThis.game?.user?.character || getPartyActors().find(a => a.isOwner);
  if (!actor) return refuse("Выделите токен своего персонажа, чтобы забрать трофей.");
  await asGM("tableLootClaim", { messageId: message.id, itemIdx, targetActorUuid: actor.uuid });
});

registerChatAction("distributeAllTableLoot", async (message) => {
  if (!globalThis.game?.user?.isGM) return;
  await asGM("tableLootClaim", { messageId: message.id, distributeAll: true });
});

/* -------------------------------------------------------------------------- */
/*  3. Живой Запрос Проверки 1d100 (с Zero-Trust verifyCheckMessage!)         */
/* -------------------------------------------------------------------------- */

function renderCheckPromptHtml(state) {
  const rows = (state.targets || []).map(t => {
    const r = state.results?.[doneKey(t.uuid)] ?? state.results?.[t.uuid];
    let badge = `<span class="gmc-small">○ ждёт</span>`;
    if (r) {
      const cls = r.success ? "roll-success" : "roll-failure";
      const tag = r.critSuccess ? "★ Крит!" : (r.critFail ? "☠ Крит-провал!" : (r.success ? `✓ +${r.deg}` : `✗ −${r.deg}`));
      badge = `<span class="${cls}"><b>${r.rollVal}/${r.threshold}</b> · ${esc(tag)}</span>`;
    }
    return `<tr><td>${esc(t.name)}</td><td style="text-align:right">${badge}</td></tr>`;
  }).join("");

  const doneCount = (state.targets || []).filter(t => Boolean(state.results?.[doneKey(t.uuid)] ?? state.results?.[t.uuid])).length;
  const totalCount = (state.targets || []).length;
  const modTxt = state.mod ? ` (${signedMod(state.mod)})` : "";
  const fearTxt = state.fearRating ? ` · Страх ${state.fearRating}` : "";

  return `<div class="gmc-chk-prompt">
    ${state.reason ? `<p class="gmc-muted" style="margin-bottom:5px">${esc(state.reason)}</p>` : ""}
    <table class="gmc-mini-tbl"><tbody>${rows}</tbody></table>
    <div class="gmc-card-actions">
      ${state.closed
        ? `<span class="gmc-small">Проверка закрыта (${doneCount}/${totalCount})</span>`
        : `<button type="button" class="gmc-btn-mini" data-gmc-act="rollPromptCheck"><i class="fa-solid fa-dice-d20"></i> Бросить 1d100${esc(modTxt)}${esc(fearTxt)}</button>
           <button type="button" class="gmc-btn-mini gmc-gm-only" data-gmc-act="closeCheckPrompt"><i class="fa-solid fa-lock"></i> Закрыть</button>`}
    </div>
  </div>`;
}

export async function postLiveCheckPrompt({
  skillKey = "awareness",
  mod = 0,
  fearRating = 0,
  reason = "",
  actors = null
} = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Только ГМ может отправлять запрос проверки.");
  const targets = (actors?.length ? actors : getPartyActors()).map(a => ({ uuid: a.uuid, name: a.name }));
  if (!targets.length) return refuse("Нет героев для запроса проверки.");
  const skObj = getSkillsList().find(s => s.key === skillKey) || { key: skillKey, label: skillKey };
  const state = {
    id: randomId(8),
    skillKey,
    skillLabel: fearRating ? `Тест Страха ${fearRating}` : skObj.label,
    mod: Math.round(Number(mod) || 0),
    fearRating: Number(fearRating) || 0,
    reason,
    targets,
    results: {},
    closed: false
  };
  return postSimpleCard(null, `Запрос проверки: ${state.skillLabel}`, renderCheckPromptHtml(state), {
    subtitle: `Модификатор ${signedMod(state.mod)} · 0/${targets.length}`,
    icon: "fa-solid fa-bullhorn",
    messageMode: "public",
    flags: { gmcCheckPrompt: state }
  });
}

export async function openCheckPromptDialog({ skillKey = "awareness", mod = 0 } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Только для ГМа.");
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const skOpts = getSkillsList().map(s => `<option value="${esc(s.key)}"${s.key === skillKey ? " selected" : ""}>${esc(s.label)}</option>`).join("");
  const diffOpts = DIFFICULTY_SCALE_40K.map(d => `<option value="${d.mod}"${d.mod === mod ? " selected" : ""}>${signedMod(d.mod)} — ${esc(d.label)}</option>`).join("");
  const data = await DialogV2.prompt({
    window: { title: "Запрос проверки отряду (1d100)" },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label class="gmc-span2"><span>Навык / Характеристика</span><select name="skill">${skOpts}</select></label>
      <label><span>Сложность 40k</span><select name="diff">${diffOpts}</select></label>
      <label><span>Рейтинг Страха (если Страх)</span><input type="number" name="fear" value="0" min="0" max="4"></label>
      <label class="gmc-span2"><span>Контекст для игроков</span><input type="text" name="reason" placeholder="Вентиляция за спиной странно скрежещет…"></label>
    </div>`,
    ok: {
      label: "Отправить в чат",
      callback: (_e, btn) => ({
        skillKey: btn.form.elements.skill.value,
        mod: Number(btn.form.elements.diff.value) || 0,
        fearRating: Number(btn.form.elements.fear.value) || 0,
        reason: btn.form.elements.reason.value.trim()
      })
    },
    rejectClose: false
  });
  if (!data) return null;
  return postLiveCheckPrompt(data);
}

// Серверный Zero-Trust обработчик записи результата в живую карточку проверки
registerGMHandler("recordPromptCheck", async ({ promptMessageId, rollMessageId, actorUuid, close = false } = {}, userId) => {
  const promptMsg = globalThis.game?.messages?.get?.(promptMessageId);
  const state = promptMsg?.flags?.[SYS]?.gmcCheckPrompt;
  if (!promptMsg || !state) return { ok: false };
  const caller = globalThis.game?.users?.get?.(userId);
  if (!caller) return { ok: false };

  const nextState = globalThis.foundry.utils.deepClone(state);
  if (close) {
    if (!caller.isGM) return { ok: false };
    nextState.closed = true;
  } else {
    if (nextState.closed) return { ok: false };
    const actor = resolveActor(actorUuid);
    if (!actor || !userOwnsAny(userId, actor)) return { ok: false };
    const usedIds = Array.isArray(nextState.usedMsgIds) ? nextState.usedMsgIds : [];
    if (!rollMessageId || usedIds.includes(rollMessageId)) {
      notifyUser(userId, "Этот бросок уже засчитан.", "warn");
      return { ok: false };
    }
    // Ждём репликацию реального ChatMessage броска
    const rollMsg = await findRecentMessage(m => m.id === rollMessageId, { tries: 8, delayMs: 120 });
    const verified = verifyCheckMessage(rollMsg, caller, nextState, { expectedActor: actor });
    if (!verified?.ok) {
      notifyUser(userId, "Не удалось верифицировать бросок проверки.", "warn");
      return { ok: false };
    }
    nextState.usedMsgIds = [...usedIds, rollMsg.id];
    if (!nextState.targets.some(t => t.uuid === actor.uuid)) {
      nextState.targets.push({ uuid: actor.uuid, name: actor.name });
    }
    nextState.results[doneKey(actor.uuid)] = {
      msgId: rollMsg.id,
      rollVal: verified.rollVal,
      threshold: verified.threshold,
      success: verified.success,
      deg: verified.deg,
      critSuccess: verified.critSuccess,
      critFail: verified.critFail
    };
  }

  const doneCount = (nextState.targets || []).filter(t => Boolean(nextState.results?.[doneKey(t.uuid)] ?? nextState.results?.[t.uuid])).length;
  const totalCount = (nextState.targets || []).length;
  const content = `<div class="wh-roll-result gmc-card"><header class="gmc-card-head"><span class="gmc-card-ico"><i class="fa-solid fa-bullhorn" aria-hidden="true"></i></span><div class="gmc-card-ident"><span class="gmc-card-title">Запрос проверки: ${esc(nextState.skillLabel)}</span><span class="gmc-card-sub">Модификатор ${signedMod(nextState.mod)} · ${doneCount}/${totalCount}</span></div></header><div class="gmc-card-body">${renderCheckPromptHtml(nextState)}</div></div>`;
  await promptMsg.update({ content, [`flags.${SYS}.gmcCheckPrompt`]: nextState });
  return { ok: true };
}, {
  auth: "active",
  queueGroup: "checkPrompt",
  serialKey: ({ promptMessageId }) => promptMessageId || null
});

registerChatAction("rollPromptCheck", async (message) => {
  const state = message?.flags?.[SYS]?.gmcCheckPrompt;
  if (!state || state.closed) return;
  const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).find(t => t?.actor?.isOwner)?.actor;
  const actor = ctrl || globalThis.game?.user?.character || getPartyActors().find(a => a.isOwner);
  if (!actor) return refuse("Выделите токен своего персонажа, чтобы пройти проверку.");
  const rolled = await rollSkillCheck(actor, state.skillKey, {
    mod: state.mod,
    fearRating: state.fearRating,
    promptId: state.id
  });
  if (rolled?.message) {
    await asGM("recordPromptCheck", {
      promptMessageId: message.id,
      rollMessageId: rolled.message.id,
      actorUuid: actor.uuid
    });
  }
});

registerChatAction("closeCheckPrompt", async (message) => {
  if (!globalThis.game?.user?.isGM) return;
  await asGM("recordPromptCheck", { promptMessageId: message.id, close: true });
});
