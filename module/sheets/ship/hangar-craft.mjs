// module/sheets/ship/hangar-craft.mjs — ангар, жизненный цикл эскадрилий (МЛА) и воздушный/космический бой.
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { CRAFT_FUEL, ICO, isNodeDown } from "./constants.mjs";
import { openDropAssaultDialog } from "./drop-assault.mjs";

export const ShipHangarCraftMixin = {
  // Суммарная S исправных ангарных отсеков (лимит подготовки/запуска за СХ).
  _hangarCapacity() {
    return this.actor.items.filter(i => i.type === "component" && i.system.kind === "weapon"
      && i.system.weapon?.wType === "bay" && !isNodeDown(i.system))
      .reduce((a, b) => a + (Number(b.system.weapon?.strength) || 0), 0);
  },

  // Подготовка эскадрильи (с возможностью подготовить ЧАСТЬ стопки qty).
  async _prepareCraft(item) {
    if (item.system.strength === "destroyed") return ui.notifications.warn("Уничтоженная эскадрилья не может вылетать в этом бою.");
    const qty = Math.max(1, Number(item.system.qty) || 1);
    const cap = this._hangarCapacity();
    const prep = this.actor.items.filter(i => i.type === "smallCraft" && i.system.state === "prepared")
      .reduce((a, i) => a + Math.max(1, Number(i.system.qty) || 1), 0);
    const free = cap - prep;
    if (free <= 0) return ui.notifications.warn(`Лимит подготовки исчерпан (S ангаров = ${cap}).`);

    const apply = async (n) => {
      n = Math.max(1, Math.min(n, qty, free));
      if (n >= qty) return item.update({ "system.state": "prepared" });
      // Дробим: подготовленная стопка n, остаток qty−n остаётся на борту.
      const data = item.toObject(); delete data._id;
      data.system = { ...data.system, qty: n, state: "prepared", turnsOut: 0 };
      await item.update({ "system.qty": qty - n });
      await this.actor.createEmbeddedDocuments("Item", [data]);
    };

    if (qty <= 1) return apply(1);
    const max = Math.min(qty, free);
    new Dialog({
      title: `Подготовить: ${item.name}`,
      content: `<div style="padding:8px;"><div class="atk-dlg-row"><label>Сколько эскадрилий подготовить (1–${max}):</label><input id="prep-n" type="number" value="${max}" min="1" max="${max}"/></div><div class="atk-range-info" style="font-size:0.82em;">В стопке: ${qty}. Свободно к подготовке: ${free} (S ангаров ${cap}).</div></div>`,
      buttons: { ok: { label: "Подготовить", callback: async html => { await apply(parseInt(html.find("#prep-n").val()) || 1); } }, cancel: { label: "Отмена" } },
      default: "ok"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog", "wh-attack-dialog"], width: 380, resizable: true }).render(true);
  },

  // 1-клик орбитальная высадка десанта / абордажа на текущую сцену.
  _openDropAssault(opts = {}) {
    return openDropAssaultDialog(this.actor, opts);
  },

  // СХ носителя для эскадрилий: расход топлива у вылетевших, возврат перевооружённых.
  async _craftAdvanceTurn() {
    const craft = this.actor.items.filter(i => i.type === "smallCraft");
    const upd = []; const notes = []; const del = [];
    const twinQtyAdded = new Map();
    for (const i of craft) {
      const s = i.system; const fuel = CRAFT_FUEL[s.craftKind] || 4;
      const safeName = esc(i.name);
      if (s.state === "launched" || s.state === "returning") {
        const t = (Number(s.turnsOut) || 0) + 1;
        const u = { _id: i.id, "system.turnsOut": t };
        if (t >= fuel && s.state !== "returning") { u["system.state"] = "returning"; notes.push(`${safeName}: топливо исчерпано — обязательный возврат.`); }
        else if (t >= fuel) { notes.push(`${safeName}: возвращается (топливо ${t}/${fuel}).`); }
        upd.push(u);
      } else if (s.state === "rearming") {
        // Перевооружена → на борт. Сливаем в существующую stored-стопку того же типа/силы (пачкой в upd).
        const twin = craft.find(o => o.id !== i.id && o.name === i.name && o.system.state === "stored"
          && (o.system.strength || "full") === (s.strength || "full") && !del.includes(o.id));
        if (twin) {
          const prev = twinQtyAdded.get(twin.id) || { twin, delta: 0 };
          prev.delta += (Number(s.qty) || 1);
          twinQtyAdded.set(twin.id, prev);
          del.push(i.id);
          notes.push(`${safeName}: перевооружена и объединена на борту.`);
        } else {
          upd.push({ _id: i.id, "system.state": "stored", "system.turnsOut": 0 });
          notes.push(`${safeName}: перевооружена и готова на борту.`);
        }
      }
    }
    for (const { twin, delta } of twinQtyAdded.values()) {
      upd.push({ _id: twin.id, "system.qty": (Number(twin.system.qty) || 1) + delta });
    }
    if (upd.length) await this.actor.updateEmbeddedDocuments("Item", upd);
    if (del.length) await this.actor.deleteEmbeddedDocuments("Item", del);
    await this._chat(`<div class="roll-header">${ICO.dice} СХ носителя — ${esc(this.actor.name)}</div>
      <div class="roll-threshold">Обновление эскадрилий: топливо вылетевших, возврат перевооружённых.</div>
      ${notes.length ? notes.map(n => `<div class="roll-threshold" style="font-size:0.82em;">• ${n}</div>`).join("") : `<div class="roll-outcome"><span class="roll-success">Нет активных эскадрилий.</span></div>`}`);
  },

  // ── Запуск бомбардировщиков / штурмовых лодок ───────────────────────────────
  _showCraftAttack(kind, craft = null, { onConfirm = null } = {}) {
    const isBomber = kind === "bomber";
    const cCR = craft ? (Number(craft.system.cr) || 0) : 5;
    const cQty = craft ? Math.max(1, Number(craft.system.qty) || 1) : 1;
    const tTok = this._orderTarget(); const tgtA = tTok ? (tTok.actor ?? tTok.document?.actor) : null;
    const tgtArm = tgtA ? (Number(tgtA.system.derived?.chars?.armour) || 0) : 0;
    this._orderDialog({
      title: isBomber ? "Запуск бомбардировщиков" : "Запуск штурмовых лодок", gi: isBomber ? "jet-fighter" : "two-shadows",
      name: isBomber ? "Бомбардировщики" : "Штурмовые лодки", sub: craft?.name || "Заход на цель", chips: [["CR", cCR], ["Эскадрилий", cQty]],
      target: true, tgtChips: t => [["Броня", Number(t.system.derived?.chars?.armour) || 0], ["TR", Number(t.system.derived?.chars?.turretRating) || 0]],
      fields: this._odField("cf-cmd", "Command ведущего", 40) + this._odField("cf-cr", "CR судна", cCR) + this._odField("cf-sq", "Эскадрилий (крыло)", cQty, { min: 1 })
        + this._odField("cf-mod", "Доп. модификатор", 0, { note: "турели цели −" }) + (isBomber ? this._odField("cf-arm", "Мин. броня цели", tgtArm, { min: 0 }) : ""),
      total: v => ({ total: v("#cf-cmd") + v("#cf-cr") + v("#cf-mod") + (Math.max(1, v("#cf-sq")) - 1) * 5,
        parts: [["Command", v("#cf-cmd")], ["CR", v("#cf-cr")], ["крыло", (Math.max(1, v("#cf-sq")) - 1) * 5], ["мод.", v("#cf-mod")]] }),
      rules: isBomber ? "Тест Command + CR. Каждый успех — попадание (макс. 2 + 1×эскадрилья), 1d10+4 урона, щиты не спасают, 4+ успеха — крит." : "Тест Command(F) + CR. Каждый успех — 1 лодка (макс. 6) пробила корпус; 5+ успехов — крит; +10 к Ударил-отступил за каждую лодку.",
      fireLabel: isBomber ? "Заход!" : "Абордажный заход!", fireIcon: "fa-jet-fighter", reopen: () => this._showCraftAttack(kind, craft, { onConfirm }),
      onFire: async (html, tgt) => {
        if (typeof onConfirm === "function") await onConfirm();
        const cmd = parseInt(html.find("#cf-cmd").val()) || 0, cr = parseInt(html.find("#cf-cr").val()) || 0;
        const sq = parseInt(html.find("#cf-sq").val()) || 1, md = parseInt(html.find("#cf-mod").val()) || 0;
        const arm = parseInt(html.find("#cf-arm").val()) || 0;
        const wing = (sq - 1) * 5;
        const thr = cmd + cr + md + wing;
        const r = await new Roll("1d100").evaluate();
        const dos = this._dos(r.total, thr); const rolls = [r];
        let body;
        if (dos <= 0) { body = `<div class="roll-outcome"><span class="roll-failure">Заход провален.</span></div>`; }
        else if (isBomber) {
          const maxHits = 2 + sq;
          const hits = Math.min(dos, maxHits);
          let sum = 0; const parts = [];
          for (let i = 0; i < hits; i++) { const dr = await new Roll("1d10+4").evaluate(); rolls.push(dr); sum += dr.total; parts.push(dr.total); }
          const crit = dos >= 4;
          let dmg = Math.max(0, sum - arm);
          // Крит без урона Прочности всё равно наносит минимум 1 очко Прочности.
          if (crit && dmg === 0) dmg = 1;
          const tgtAttr = tgt?.uuid ? ` data-target-uuid="${esc(tgt.uuid)}"` : "";
          body = `<div class="roll-outcome"><span class="roll-success">Попаданий: <b>${hits}</b> (макс ${maxHits})${crit ? ` — <b>КРИТ</b>` : ""}</span></div>
            <div class="roll-damage-section"><div class="roll-damage-label">${ICO.dmg} Урон Прочности: <b>${dmg}</b> [${parts.join("+")}] − броня ${arm} (щиты не спасают)</div>
            ${dmg > 0 ? `<button class="wh-ship-dmg-btn" type="button" data-hi="${dmg}"${tgtAttr}>${ICO.dmg} Применить ${dmg} → ${esc(tgt?.name || "отмеченной цели")}</button>` : ""}</div>
            ${crit ? `<div class="roll-threshold" style="font-size:0.82em;">4+ успеха — бросьте Крит. таблицу.</div>` : ""}`;
        } else {
          const boats = Math.min(dos, 6);
          const crit = dos >= 5;
          body = `<div class="roll-outcome"><span class="roll-success">Лодок пробило корпус: <b>${boats}</b> (макс 6)${crit ? ` — <b>КРИТ</b>` : ""}</span></div>
            <div class="roll-threshold" style="font-size:0.85em;">Ведущий абордажа начинает Ударил-отступил (без теста Operate), бонус <b>+${boats * 10}</b> (+10 за лодку).</div>`;
        }
        await this._chat(`<div class="roll-header">${isBomber ? ICO.dmg : ICO.hit} ${isBomber ? "Бомбардировщики" : "Штурмовые лодки"} — ${esc(this.actor.name)}${tgt ? ` → ${esc(tgt.name)}` : ""}</div>
          <div class="roll-threshold">Command ${cmd} + CR ${cr}${wing ? ` + крыло ${wing}` : ""}${md ? ` ${md >= 0 ? "+" : ""}${md}` : ""} → Порог <b>${thr}</b> (цель защищается турелями!)</div>
          <div class="roll-dice">${ICO.dice} 1d100: <b>${r.total}</b> (${dos} ст.)</div>${body}`, rolls);
      }
    });
  },

  // ── Бой истребителей (встречный) ────────────────────────────────────────────
  _showFighterDialog(craft = null, { onConfirm = null } = {}) {
    const cCR = craft ? (Number(craft.system.cr) || 0) : 5;
    this._orderDialog({
      title: "Бой истребителей", gi: "jet-fighter", name: "Бой истребителей", sub: craft?.name || "Встречный тест", chips: [["CR", cCR]],
      fields: this._odField("fg-mc", "Наш Command", 40) + this._odField("fg-mcr", "Наш CR", cCR) + this._odField("fg-mb", "Наш бонус эскадрилий", 0)
        + this._odField("fg-tc", "Command врага", 40) + this._odField("fg-tcr", "CR врага", 5) + this._odField("fg-tb", "Бонус эскадрилий врага", 0),
      totalLabel: "Наш порог",
      total: v => ({ total: v("#fg-mc") + v("#fg-mcr") + v("#fg-mb"), parts: [["Command", v("#fg-mc")], ["CR", v("#fg-mcr")], ["эскадрильи", v("#fg-mb")]],
        extra: `враг ${v("#fg-tc") + v("#fg-tcr") + v("#fg-tb")}` }),
      rules: "Встречный Command + CR. +5 за присутствие бомбардировщиков/штурмовых эскадрилий и +5 за каждые 2 доп. За каждый чистый успех — 1 эскадрилья врага выведена из боя. Победа на 4+ успехов — без потерь у победителя.",
      fireLabel: "Схватка!", fireIcon: "fa-jet-fighter", reopen: () => this._showFighterDialog(craft, { onConfirm }),
      onFire: async html => {
        if (typeof onConfirm === "function") await onConfirm();
        const v = id => parseInt(html.find(id).val()) || 0;
        const myThr = v("#fg-mc") + v("#fg-mcr") + v("#fg-mb"), tgThr = v("#fg-tc") + v("#fg-tcr") + v("#fg-tb");
        const r1 = await new Roll("1d100").evaluate(), r2 = await new Roll("1d100").evaluate();
        const d1 = this._dos(r1.total, myThr), d2 = this._dos(r2.total, tgThr);
        const net = d1 - d2;
        // Книга Пустоты v.2 (стр. 142): чистые успехи выводят эскадрильи проигравшего; при победе на 4+ СУ победитель не несёт потерь.
        const tgLoss = net > 0 ? net : (net <= -4 ? 0 : (d1 > 0 ? 1 : 0));
        const myLoss = net < 0 ? -net : (net >= 4 ? 0 : (d2 > 0 ? 1 : 0));
        await this._chat(`<div class="roll-header">${ICO.hit} Бой истребителей — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">Мы: порог ${myThr}, бросок <b>${r1.total}</b> (${d1} ст.)</div>
          <div class="roll-threshold">Враг: порог ${tgThr}, бросок <b>${r2.total}</b> (${d2} ст.)</div>
          <div class="roll-outcome">${net === 0 ? `<span class="roll-failure">Ничья — можно продолжить в следующем СХ.</span>` : `<span class="roll-success">Перевес: <b>${net > 0 ? esc(this.actor.name) : "враг"}</b></span>`}</div>
          <div class="roll-threshold" style="font-size:0.85em;">Врагу выведено эскадрилий: <b>${tgLoss}</b>; нам: <b>${myLoss}</b>. (Победа на 4+ — без потерь у победителя.)</div>`, [r1, r2]);
      }
    });
  }
};

/** Просмотровые слушатели ангара (доступны и наблюдателям): открыть лист эскадрильи. */
export function bindHangarPublicListeners(sheet, html) {
  const craftId = ev => ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;
  html.find(".ship-craft-open").click(ev => sheet.actor.items.get(craftId(ev))?.sheet.render(true));
}

/** Редактируемые слушатели ангара и запусков МЛА. */
export function bindHangarListeners(sheet, html) {
  html.find(".ship-bomber-roll").click(() => sheet._showCraftAttack("bomber"));
  html.find(".ship-assault-roll").click(() => sheet._showCraftAttack("assault"));
  html.find(".ship-fighter-roll").click(() => sheet._showFighterDialog());
  html.find(".ship-drop-assault").click(() => openDropAssaultDialog(sheet.actor));

  const craftId = ev => ev.currentTarget.closest("[data-item-id]")?.dataset.itemId;
  html.find(".ship-craft-add").click(async () => {
    const [it] = await sheet.actor.createEmbeddedDocuments("Item", [
      { name: "Новая эскадрилья", type: "smallCraft", img: "systems/warhammer-dbc/assets/item-icons/small-craft.svg" }
    ]);
    it?.sheet.render(true);
  });
  html.find(".ship-craft-del").click(async ev => {
    const it = sheet.actor.items.get(craftId(ev));
    if (!it) return;
    const ok = await Dialog.confirm({
      title: "Удалить эскадрилью",
      content: `<p>Убрать эскадрилью «<b>${esc(it.name)}</b>» из ангара?</p>`
    });
    if (ok) await it.delete();
  });
  html.find(".ship-craft-qty-inp").on("change", ev => {
    ev.stopPropagation();
    const it = sheet.actor.items.get(craftId(ev));
    if (it) it.update({ "system.qty": Math.max(1, parseInt(ev.currentTarget.value) || 1) });
  });
  html.find(".ship-craft-loss").click(ev => {
    const it = sheet.actor.items.get(craftId(ev)); if (!it) return;
    const cur = it.system.strength || "full";
    const next = cur === "full" ? "half" : "destroyed";
    it.update({ "system.strength": next, ...(next === "destroyed" ? { "system.state": "stored", "system.turnsOut": 0 } : {}) });
  });
  // Жизненный цикл: подготовить → отменить/запуск → возврат (перевооружение).
  html.find(".ship-craft-prepare").click(ev => {
    const it = sheet.actor.items.get(craftId(ev)); if (it) sheet._prepareCraft(it);
  });
  html.find(".ship-craft-unprepare").click(ev => {
    const it = sheet.actor.items.get(craftId(ev));
    if (it) it.update({ "system.state": "stored", "system.turnsOut": 0 });
  });
  html.find(".ship-craft-launch").click(async ev => {
    const it = sheet.actor.items.get(craftId(ev)); if (!it) return;
    if (it.system.strength === "destroyed") return ui.notifications.warn("Уничтоженная эскадрилья не может вылетать.");
    const kind = ev.currentTarget.dataset.kind;
    const markLaunched = () => it.update({ "system.state": "launched", "system.turnsOut": 0 });
    if (kind === "fighter") sheet._showFighterDialog(it, { onConfirm: markLaunched });
    else if (kind === "bomber" || kind === "assault") sheet._showCraftAttack(kind, it, { onConfirm: markLaunched });
    else {
      await markLaunched();
      await sheet._chat(`<div class="roll-header">${ICO.dice} Вылет МЛА — ${esc(sheet.actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">«${esc(it.name)}» (${it.system.qty || 1} эск.) покидает ангар.</span></div>`);
    }
  });
  html.find(".ship-craft-return").click(ev => {
    const it = sheet.actor.items.get(craftId(ev)); if (!it) return;
    it.update({ "system.state": "rearming", "system.turnsOut": 0 });
  });
  // СХ носителя: топливо −1 у вылетевших (по исчерпании — обязательный возврат);
  // перевооружающиеся возвращаются на борт.
  html.find(".ship-hangar-advance").click(() => sheet._craftAdvanceTurn());
}
