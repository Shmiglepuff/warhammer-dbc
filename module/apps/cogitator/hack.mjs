// module/apps/cogitator/hack.mjs
// Взлом когитатора (Tech-Use + тревога + шёпот ГМу) и сохранение дневника терминала.

import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { computeActorCyberDefense, resolveSkillEffectiveTotal } from "../../helpers/noosphere-hacking.mjs";
import { esc } from "../../helpers/html.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { NS, FLAG, secMod, secLabel, getCog, prependDiaryLogEntry, removeDiaryLogEntry, formatCogTimestamp } from "./model.mjs";

export function findHackerActor() {
  const tok = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor;
  if (tok) return tok;
  if (game.user.character) return game.user.character;
  return game.actors.find(a => a.type === "character" && a.isOwner && a.hasPlayerOwner) || null;
}

export async function runCogitatorHack(app) {
  if (app._hacking) return;
  app._hacking = true;
  try {
    const d = getCog(app.journal);
    if (!d) return;
    if (app._lockLeft() > 0 && !game.user.isGM) {
      app.cmdMsg = `> ТЕРМИНАЛ ЗАБЛОКИРОВАН: ${app._lockLeft()} С`;
      app.render(false);
      return;
    }
    if (d.hackable === false) { app.cmdMsg = "> ЗАЩИТА НЕ ПОДДАЁТСЯ: УЗЕЛ ИЗОЛИРОВАН"; app.render(false); return; }
    const page = app._page(d, app.currentPageId);
    if (!page) return;
    const actor = app._hacker();
    if (!actor) { app.cmdMsg = "> НЕТ ОПЕРАТОРА: ВЫБЕРИТЕ СВОЙ ТОКЕН"; app.render(false); return; }

    // DoomBC Core стр. 25, 61: взлом электронных систем — комбинированный Tech-Use(I) + Security(I)
    // (учитывает grantedRank, miscBonus и модификатор Ноосферного Подключения при подключении к Ноосфере).
    const def = computeActorCyberDefense(actor);
    const mod = secMod(d.security);
    const uplinkMod = def.connected ? def.uplink.testMod : 0;
    const baseTech = resolveSkillEffectiveTotal(actor, "techUse");
    const baseSec = resolveSkillEffectiveTotal(actor, "security");
    const fatPen = evaluateFatiguePenalty(actor, "int").penalty;
    const thrTech = baseTech + mod + uplinkMod + fatPen;
    const thrSec = baseSec + mod + fatPen;
    const target = Math.max(1, Math.min(thrTech, thrSec));
    const infoWard = Math.max(0, Math.trunc(Number(d.infoWard) || 0));

    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    const tRes = evalTest(rv, target, testOpts(actor, "int"));
    const dos = tRes.success ? tRes.deg : -tRes.deg;
    const ok = tRes.success && (infoWard <= 0 || tRes.deg > infoWard);
    const title = esc(d.title || app.journal?.name || "Когитатор");
    if (ok) {
      app.unlocked.add(page.id);
      // Персистентная синхронизация взлома на всю партию (через флаг журнала)
      const prevHacked = Array.isArray(d.hackedPages) ? d.hackedPages : [];
      if (!prevHacked.includes(page.id)) {
        if (game.user.isGM || app.journal?.isOwner) {
          await app.journal.update({ [`flags.${NS}.${FLAG}.hackedPages`]: [...prevHacked, page.id] });
        } else {
          sendGmRequest("cogitatorHackUnlock", { journalId: app.journalId, pageId: page.id })
            .catch(err => console.warn("warhammer-dbc | cogitatorHackUnlock:", err));
        }
      }
      const names = Object.fromEntries((d.pages || []).map(p => [p.id, p.name]));
      app.foundPage = page.id;
      app.found = (page.links || []).filter(l => !l.token && l.command && l.target).map(l => `${l.command} → ${names[l.target] || "?"}`);
      app.cmdMsg = `> ВЗЛОМ УСПЕШЕН (${tRes.deg} ст.)${app.found.length ? "" : (/【B】/.test(page.body || "") || (page.actions || []).some(a => a.locked) ? ": ДАННЫЕ И СИСТЕМЫ РАЗБЛОКИРОВАНЫ" : ": СКРЫТЫХ ДАННЫХ НЕТ")}`;
      app._typedPage = null;
    } else {
      const failMag = tRes.success ? 1 : Math.max(1, tRes.deg);
      const secs = 20 * failMag;
      app.lockUntil = Date.now() + secs * 1000;
      app._alarm = true;
      app.cmdMsg = tRes.success && infoWard > 0
        ? `> ИНФОГРАЖДЕНИЕ (${infoWard}) ОТРАЗИЛО ВТОРЖЕНИЕ. БЛОКИРОВКА ${secs} С`
        : `> ТРЕВОГА: НЕСАНКЦИОНИРОВАННЫЙ ДОСТУП. БЛОКИРОВКА ${secs} С`;
    }
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      rolls: [roll],
      sound: CONFIG.sounds.dice,
      content: `<div class="wh-cog-hackmsg ${ok ? "ok" : "bad"}"><b><i class="fa-solid fa-terminal"></i> Взлом когитатора «${title}»</b>
        <div>Комб. тест (стр. 61): Tech-Use ${baseTech}${uplinkMod ? ` ${uplinkMod > 0 ? "+" : ""}${uplinkMod} Аплинк` : ""} / Security ${baseSec}, защита «${secLabel(d.security)}» ${mod >= 0 ? "+" : ""}${mod} → предел <b>${target}</b>${infoWard ? ` · Инфограждение <b>${infoWard}</b>` : ""}</div>
        <div>1d100 = <b>${rv}</b> — ${ok ? `успех, ${tRes.deg} ст.` : (tRes.success && infoWard > 0 ? `отражено Инфограждением (${tRes.deg} ≤ ${infoWard})` : `провал, ${tRes.deg} ст.`)}</div></div>`
    });
    if (!ok && dos <= -3) {
      await ChatMessage.create({
        content: `<b>Когитатор «${title}»:</b> ${esc(actor.name)} провалил взлом на ${Math.abs(dos)} ст. — дух машины разгневан, узел поднимает тревогу.`,
        whisper: game.users.filter(u => u.isGM).map(u => u.id)
      });
    }
    if (app.rendered) app.render(false);
  } catch (err) {
    console.error("warhammer-dbc | CogitatorConsole _hack:", err);
    ui.notifications?.error(`Когитатор: ошибка взлома — ${err?.message || err}`);
  } finally {
    app._hacking = false;
  }
}

export async function saveCogitatorDiary(app, payload) {
  const j = app.journal; if (!j) return;
  const d = getCog(j);
  const page = app._page(d, app.currentPageId);
  if (!page?.input) return;
  const shared = !!page.inputShared;
  const req = (payload && typeof payload === "object")
    ? payload
    : { op: "note", text: String(payload ?? "") };
  const op = req.op || "note";
  const val = String(req.text ?? "").slice(0, op === "log-add" ? 4000 : 20000);
  if (op === "log-add" && !val.trim()) return;

  if (game.user.isGM || j.isOwner) {
    try {
      const pages = foundry.utils.deepClone(d.pages || []);
      const pg = pages.find(p => p.id === page.id); if (!pg) return;
      if (op === "log-add") {
        const entry = {
          ts: Date.now(),
          stamp: formatCogTimestamp(Date.now()),
          authorId: game.user.id,
          author: game.user.name || "Оператор",
          text: val.trim()
        };
        if (shared) pg.logEntries = prependDiaryLogEntry(pg.logEntries, entry);
        else {
          pg.userLogs ||= {};
          pg.userLogs[game.user.id] = prependDiaryLogEntry(pg.userLogs[game.user.id], entry);
        }
      } else if (op === "log-del") {
        const entryId = String(req.entryId || "");
        const targetUid = String(req.targetUserId || game.user.id);
        if (shared) pg.logEntries = removeDiaryLogEntry(pg.logEntries, entryId);
        else {
          pg.userLogs ||= {};
          pg.userLogs[targetUid] = removeDiaryLogEntry(pg.userLogs[targetUid], entryId);
        }
      } else {
        if (shared) pg.inputText = val;
        else { (pg.entries ||= {})[game.user.id] = val; }
      }
      await j.update({ [`flags.${NS}.${FLAG}.pages`]: pages });
    } catch (err) {
      console.error("warhammer-dbc | cogitatorDiary save:", err);
      ui.notifications?.error("Когитатор: не удалось сохранить запись дневника.");
    }
  } else {
    try {
      await sendGmRequest("cogitatorDiary", {
        journalId: app.journalId,
        pageId: page.id,
        op,
        text: val,
        entryId: req.entryId || ""
      });
      app.cmdMsg = op === "log-del" ? "> ЗАПИСЬ УДАЛЕНА" : "> ЗАПИСЬ СОХРАНЕНА";
    } catch (err) {
      console.warn("warhammer-dbc | cogitatorDiary:", err);
      app.cmdMsg = "> ОШИБКА ПЕРЕДАЧИ ЗАПИСИ";
    }
    if (app.rendered) app.render(false);
  }
}

export async function runCogitatorAction(app, actionId) {
  const j = app.journal;
  const d = j ? getCog(j) : null;
  const page = app._page(d, app.currentPageId);
  const act = (page?.actions || []).find(a => a.id === actionId);
  if (!j || !d || !page || !act) return;

  const isGM = Boolean(game.user.isGM && !app.asPlayer);
  const pageUnlocked = app._isPageUnlocked(d, page.id);
  if (act.locked && !isGM && !pageUnlocked) {
    app.cmdMsg = "> ДОСТУП ЗАПРЕЩЁН: ТРЕБУЕТСЯ ВЗЛОМ СИСТЕМЫ";
    if (app.rendered) app.render(false);
    return;
  }

  const nextState = act.type === "clue" ? true : !act.state;
  const stateLabel = act.type === "clue"
    ? "ИЗВЛЕЧЕНО"
    : (nextState ? (act.onLabel || "ВКЛ") : (act.offLabel || "ВЫКЛ"));

  try {
    if (game.user.isGM || j.isOwner) {
      const pages = foundry.utils.deepClone(d.pages || []);
      const pg = pages.find(p => p.id === page.id);
      const targetAct = (pg?.actions || []).find(a => a.id === actionId);
      if (targetAct) {
        if (targetAct.type === "clue") targetAct.claimed = true;
        else targetAct.state = nextState;
      }
      if (act.type === "sceneDoors" && game.user.isGM) {
        const sc = canvas?.scene || game.scenes?.active;
        const doorWalls = (sc?.walls || []).filter(w => Number(w.door) > 0);
        if (doorWalls.length) {
          const ds = nextState ? (CONST.WALL_DOOR_STATES?.OPEN ?? 1) : (CONST.WALL_DOOR_STATES?.CLOSED ?? 0);
          await sc.updateEmbeddedDocuments("Wall", doorWalls.map(w => ({ _id: w.id, ds })));
        }
      }
      await j.update({ [`flags.${NS}.${FLAG}.pages`]: pages });
    } else {
      await sendGmRequest("cogitatorAction", { journalId: app.journalId, pageId: page.id, actionId });
    }

    const actor = app._hacker();
    const title = esc(d.title || j.name || "Когитатор");
    const tone = act.type === "alarm" && nextState ? "bad" : "ok";
    const ico = act.type === "clue" ? "fa-file-shield"
      : act.type === "sceneDoors" ? (nextState ? "fa-door-open" : "fa-door-closed")
      : act.type === "alarm" ? "fa-triangle-exclamation"
      : "fa-microchip";
    await ChatMessage.create({
      speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
      content: `<div class="wh-cog-hackmsg ${tone}"><b><i class="fa-solid ${ico}"></i> Когитатор «${title}» — ${esc(act.label)}</b>`
        + `<div>Статус: <b>${esc(stateLabel)}</b></div>`
        + (act.text ? `<div>${esc(act.text)}</div>` : "")
        + `</div>`
    });
    app.cmdMsg = `> ${String(act.label || "СИСТЕМА").toUpperCase()}: ${stateLabel}`;
    if (act.type === "alarm" && nextState) app._alarm = true;
  } catch (err) {
    console.error("warhammer-dbc | runCogitatorAction:", err);
    app.cmdMsg = "> ОШИБКА ВЫПОЛНЕНИЯ КОМАНДЫ";
  }
  if (app.rendered) app.render(false);
}
