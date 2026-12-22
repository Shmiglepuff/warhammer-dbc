// module/apps/cogitator/hack.mjs
// Взлом когитатора (Tech-Use + тревога + шёпот ГМу) и сохранение дневника терминала.

import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { computeActorCyberDefense, resolveSkillEffectiveTotal } from "../../helpers/noosphere-hacking.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { NS, FLAG, secMod, secLabel, getCog, prependDiaryLogEntry, removeDiaryLogEntry, formatCogTimestamp } from "./model.mjs";

export function findHackerActor() {
  const tok = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor;
  if (tok) return tok;
  if (game.user.character) return game.user.character;
  return game.actors.find(a => a.type === "character" && a.isOwner && a.hasPlayerOwner) || null;
}

async function applyCogitatorHackOutcome(app, d, page, actor, { ok, deg = 1, dos = 1, infoWard = 0, hitWard = false }) {
  const title = esc(d.title || app.journal?.name || "Когитатор");
  if (ok) {
    app.unlocked.add(page.id);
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
    app.cmdMsg = `> ВЗЛОМ УСПЕШЕН (${deg} ст.)${app.found.length ? "" : (/【B】/.test(page.body || "") || (page.actions || []).some(a => a.locked) ? ": ДАННЫЕ И СИСТЕМЫ РАЗБЛОКИРОВАНЫ" : ": СКРЫТЫХ ДАННЫХ НЕТ")}`;
    app._typedPage = null;
  } else {
    const failMag = hitWard ? 1 : Math.max(1, Math.abs(deg || 1));
    const secs = 20 * failMag;
    app.lockUntil = Date.now() + secs * 1000;
    app._alarm = true;
    app.cmdMsg = hitWard && infoWard > 0
      ? `> ИНФОГРАЖДЕНИЕ (${infoWard}) ОТРАЗИЛО ВТОРЖЕНИЕ. БЛОКИРОВКА ${secs} С`
      : `> ТРЕВОГА: НЕСАНКЦИОНИРОВАННЫЙ ДОСТУП. БЛОКИРОВКА ${secs} С`;
    if (dos <= -3) {
      await ChatMessage.create({
        content: `<div class="wh-cog-hackmsg bad"><b>Когитатор «${title}»</b>${esc(actor.name)} провалил взлом на ${Math.abs(dos)} ст. — дух машины разгневан, узел поднимает тревогу.</div>`,
        whisper: game.users.filter(u => u.isGM).map(u => u.id)
      });
    }
  }
}

async function runCogitatorDiceHack(app, d, page, actor) {
  // DoomBC Core стр. 25, 61: взлом электронных систем — комбинированный Tech-Use(I) + Security(I)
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

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    rolls: [roll],
    sound: CONFIG.sounds.dice,
    content: `<div class="wh-cog-hackmsg ${ok ? "ok" : "bad"}"><b><i class="fa-solid fa-terminal"></i> Взлом когитатора «${title}»</b>
      <div>Комб. тест (стр. 61): Tech-Use ${baseTech}${uplinkMod ? ` ${uplinkMod > 0 ? "+" : ""}${uplinkMod} Аплинк` : ""} / Security ${baseSec}, защита «${secLabel(d.security)}» ${mod >= 0 ? "+" : ""}${mod} → предел <b>${target}</b>${infoWard ? ` · Инфограждение <b>${infoWard}</b>` : ""}</div>
      <div>1d100 = <b>${rv}</b> — ${ok ? `успех, ${tRes.deg} ст.` : (tRes.success && infoWard > 0 ? `отражено Инфограждением (${tRes.deg} ≤ ${infoWard})` : `провал, ${tRes.deg} ст.`)}</div></div>`
  });

  await applyCogitatorHackOutcome(app, d, page, actor, {
    ok,
    deg: tRes.deg,
    dos,
    infoWard,
    hitWard: tRes.success && !ok
  });
  return { ok, dos, summary: ok ? `Бросок 1d100 = ${rv} ≤ ${target} (${tRes.deg} ст.)` : `Бросок 1d100 = ${rv} против ${target}` };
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

    let worldMode = "hybrid";
    try { worldMode = String(game.settings?.get?.("warhammer-dbc", "hackMinigamesMode") || "hybrid"); } catch {}
    const cogGame = String(d.hackGame || "auto");
    const infoWard = Math.max(0, Math.trunc(Number(d.infoWard) || 0));
    const playerSelfAllowed = Boolean(game.user?.isGM) || d.allowPlayerSelfHack === true;

    if (worldMode === "dice_only" || cogGame === "dice") {
      await runCogitatorDiceHack(app, d, page, actor);
    } else if (!playerSelfAllowed) {
      // По базе игрок не запускает мини-игру сам: отправляет запрос ГМу или бросает 1d100
      const title = d.title || app.journal?.name || "Когитатор";
      const choice = await new Promise((resolve) => {
        let settled = false;
        const done = (v) => { if (!settled) { settled = true; resolve(v); } };
        const btns = {
          request: {
            icon: '<i class="fa-solid fa-paper-plane"></i>',
            label: "Запросить мини-игру у ГМа",
            callback: () => done("request")
          }
        };
        if (worldMode !== "minigame_only") {
          btns.dice = {
            icon: '<i class="fa-solid fa-dice-d20"></i>',
            label: "Бросок 1d100",
            callback: () => done("dice")
          };
        }
        btns.cancel = { label: "Отмена", callback: () => done("cancel") };
        new WhDialog({
          title: `Взлом когитатора — ${title}`,
          content: `<div class="cog-dlg"><p>Интерактивные мини-игры взлома выводит ГМ. Вы можете отправить запрос ГМу или выполнить классическую проверку <b>1d100</b>.</p></div>`,
          buttons: btns,
          default: "request",
          close: () => done("cancel")
        }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 420 }).render(true);
      });
      if (choice === "request") {
        const { requestCogitatorHack } = await import("../hacking/boot.mjs");
        const sent = await requestCogitatorHack({
          journalId: app.journalId,
          pageId: page.id,
          targetTitle: title,
          security: d.security || "mid",
          infoWard,
          gameKey: cogGame,
          actor
        });
        app.cmdMsg = sent ? "> ЗАПРОС НА МИНИ-ИГРУ ОТПРАВЛЕН ГМУ" : "> НЕТ АКТИВНОГО ГМА";
      } else if (choice === "dice") {
        await runCogitatorDiceHack(app, d, page, actor);
      } else {
        app.cmdMsg = "> СЕАНС ВЗЛОМА ОТМЕНЁН";
      }
    } else {
      const { openHackMinigame } = await import("../hacking/app.mjs");
      const res = await openHackMinigame({
        actor,
        targetTitle: d.title || app.journal?.name || "Когитатор",
        security: d.security || "mid",
        infoWard,
        gameKey: cogGame,
        context: "cogitator",
        allowSwitch: Boolean(game.user?.isGM),
        allowDiceFallback: worldMode === "hybrid",
        onDiceFallback: () => runCogitatorDiceHack(app, d, page, actor),
        _authorized: true
      });
      if (res?.mode === "cancelled") {
        app.cmdMsg = "> СЕАНС ВЗЛОМА ПРЕРВАН ОПЕРАТОРОМ";
      } else if (res?.mode === "minigame") {
        await applyCogitatorHackOutcome(app, d, page, actor, {
          ok: Boolean(res.ok),
          deg: Math.max(1, Math.abs(res.dos || 1)),
          dos: Number(res.dos) || (res.ok ? 1 : -2),
          infoWard,
          hitWard: false
        });
      }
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
  const page = d?.pages?.find(p => p.id === app.currentPageId);
  if (!page?.input) {
    ui.notifications?.warn("Страница дневника недоступна. Скопируйте текст и выберите другую страницу.");
    return false;
  }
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
      const pg = pages.find(p => p.id === page.id); if (!pg) return false;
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
      return true;
    } catch (err) {
      console.error("warhammer-dbc | cogitatorDiary save:", err);
      ui.notifications?.error("Когитатор: не удалось сохранить запись дневника.");
      return false;
    }
  } else {
    try {
      const sent = await sendGmRequest("cogitatorDiary", {
        journalId: app.journalId,
        pageId: page.id,
        op,
        text: val,
        entryId: req.entryId || ""
      });
      app.cmdMsg = !sent
        ? "> НЕТ АКТИВНОГО ГМ: ИЗМЕНЕНИЕ НЕ СОХРАНЕНО"
        : (op === "log-del" ? "> ЗАПИСЬ УДАЛЕНА" : "> ЗАПИСЬ ОТПРАВЛЕНА");
      if (!sent) return false;
    } catch (err) {
      console.warn("warhammer-dbc | cogitatorDiary:", err);
      app.cmdMsg = "> ОШИБКА ПЕРЕДАЧИ ЗАПИСИ";
      return false;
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
