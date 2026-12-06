// module/nightlords/guide.mjs
// ════════════════════════════════════════════════════════════════════════
//  «Кодекс Ночи» — справочник Liber Noctis в одном окне: Наследие и
//  Приёмные Сыны, Ужас, Суд, Охота и Тьма, Видения, Пути, Таланты,
//  Фракции, Банды, Нострамский. Открывается по гербу на вкладке НОЧЬ и в виджете.
// ════════════════════════════════════════════════════════════════════════
import { nlData, esc, md, hasTalent } from "./core.mjs";

const { ApplicationV2 } = foundry.applications.api;
const SECTIONS = [
  ["nostramo", "fa-city", "Нострамо"],
  ["legion", "fa-users-rays", "Легион"],
  ["heritage", "fa-dna", "Наследие"],
  ["terror", "fa-skull", "Ужас сцены"],
  ["judge", "fa-gavel", "Суд и трофеи"],
  ["hunt", "fa-paw", "Охота и Тьма"],
  ["visions", "fa-eye", "Видения"],
  ["paths", "fa-route", "Три Пути"],
  ["talents", "fa-hand-sparkles", "Таланты"],
  ["necro", "fa-microchip", "Некрокузнец"],
  ["fleet", "fa-shuttle-space", "Флот"],
  ["factions", "fa-people-group", "Фракции"],
  ["bands", "fa-dice-d10", "Банды"],
  ["tongue", "fa-language", "Нострамский"]
];
const tbl = (head, rows) => `<table class="nlg-tbl"><tr>${head.map(h => `<th>${esc(h)}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${md(c).replace(/^<p>|<\/p>$/g, "")}</td>`).join("")}</tr>`).join("")}</table>`;
const strip = (t) => String(t || "").replace(/^##[^\n]*\n/, "");

/**
 * Текст главы книги → HTML: заголовки ##/###, таблицы, абзацы и списки (md),
 * блоки «::: тип заголовок|подзаголовок» — карточки, цитаты (prophecy/vox/interlude).
 */
const QUOTE = new Set(["prophecy", "vox", "interlude"]);
function bookMd(src) {
  const out = [], stack = []; let buf = [], rows = null;
  const flushText = () => { if (buf.length) { out.push(md(buf.join("\n"))); buf = []; } };
  const flushTable = () => {
    if (!rows) return;
    const body = rows.filter(r => !/^\|\s*-/.test(r)).map(r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim()));
    const [head, ...rest] = body;
    out.push(tbl(head.map(h => h.replace(/\*\*/g, "")), rest)); rows = null;
  };
  const flush = () => { flushTable(); flushText(); };
  for (const raw of String(src || "").split("\n")) {
    const l = raw.trim();
    const open = l.match(/^:{3,}\s+(\w+)\s*(.*)$/);
    if (open) {
      flush();
      const type = open[1], args = open[2].split("|").map(x => x.trim());
      if (QUOTE.has(type)) {
        const cite = type === "vox" ? args[0] : args[1] || "";
        if (type === "interlude") { out.push(`<blockquote class="nlg-q nlg-q-interlude"><p>${esc(cite)}</p></blockquote>`); stack.push("none"); continue; }
        out.push(`<blockquote class="nlg-q nlg-q-${type}">`);
        stack.push(`${cite ? `<cite>— ${esc(cite)}</cite>` : ""}</blockquote>`); continue;
      }
      if (type === "wide") { stack.push(""); continue; }
      const title = type === "era" ? `${args[0]} · ${args[1] || ""}` : args[0];
      const sub = type === "era" ? "" : (args[1] && !/\.(jpe?g|png|webp)$/i.test(args[1]) ? args[1] : "");
      out.push(`<div class="nlg-card nlg-card-${type}"><h4>${esc(title)}</h4>${sub ? `<em>${esc(sub)}</em>` : ""}`);
      stack.push("</div>"); continue;
    }
    if (/^:{3,}\s*$/.test(l)) { flush(); const close = stack.pop(); if (close && close !== "none") out.push(close); continue; }
    if (l.startsWith("|")) { flushText(); (rows ||= []).push(l); continue; }
    flushTable();
    const h = l.match(/^(#{2,3})\s+(.*)$/);
    if (h) { flushText(); out.push(`<h${h[1].length + 1}>${esc(h[2])}</h${h[1].length + 1}>`); continue; }
    if (/^\{\.|^!\[/.test(l)) continue;
    buf.push(raw);
  }
  flush();
  while (stack.length) { const c = stack.pop(); if (c && c !== "none") out.push(c); }
  return out.join("");
}

export class NightGuide extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "wh-nl-guide",
    classes: ["warhammer-dbc", "wh-nl-guide"],
    window: { title: "Кодекс Ночи — Liber Noctis", icon: "fa-solid fa-moon", resizable: true },
    position: { width: 860, height: 680 }
  };
  constructor(opts = {}) {
    super(opts);
    this.section = opts.section || "heritage";
    this.actor = opts.actor || null;
    this.facCat = "";
  }
  async _renderHTML() {
    const NL = await nlData();
    const nav = SECTIONS.map(([k, i, l]) => `<a class="nlg-nav-i ${k === this.section ? "on" : ""}" data-sec="${k}"><i class="fa-solid ${i}"></i><span>${l}</span></a>`).join("");
    return `<div class="nlg-root">
      <nav class="nlg-nav"><div class="nlg-mark"><img src="systems/warhammer-dbc/assets/elite-icons/elite-nightlords.webp" alt=""/><b>Liber Noctis</b><small>Кодекс Ночи</small></div>${nav}</nav>
      <section class="nlg-body">${this._section(NL)}</section></div>`;
  }
  _replaceHTML(html, content) {
    const keep = content.querySelector(".nlg-body")?.dataset.sec === this.section ? content.querySelector(".nlg-body").scrollTop : 0;
    content.innerHTML = html;
    const body = content.querySelector(".nlg-body");
    body.dataset.sec = this.section; body.scrollTop = keep;
  }
  _onRender() {
    const el = this.element;
    el.querySelectorAll("[data-sec]").forEach(a => a.addEventListener("click", () => { this.section = a.dataset.sec; this.render(); }));
    el.querySelector(".nlg-fac-pick")?.addEventListener("change", ev => { this.facCat = ev.target.value; this.render(); });
    el.querySelector("[data-nlg-band]")?.addEventListener("click", () => rollWarband());
  }

  _section(NL) {
    const S = this.section, a = this.actor;
    if (S === "nostramo") return `<h2>Нострамо и Ночной Призрак</h2><p class="nlg-lead">Глава I книги: мир вечной ночи, примарх-судья и десять тысяч лет Легиона.</p>
        <div class="nlg-book">${bookMd(NL.lore?.nostramo)}</div>`;
    if (S === "legion") return `<h2>VIII Легион</h2><p class="nlg-lead">Глава II книги: устройство Легиона, особые отряды, Кироптера и культура.</p>
        <div class="nlg-book">${bookMd(NL.lore?.legion)}</div>
        <h3>Роты Легиона</h3><div class="nlg-companies">${(NL.companies || []).map(c => `<div class="nlg-co"><b>${c.num}</b><div><h5>${esc(c.name)}</h5><p>${esc(c.text)}</p></div></div>`).join("")}</div>`;
    if (S === "fleet") {
      const F = NL.fleet;
      return `<h2>Флот VIII Легиона</h2><p class="nlg-lead">Глава VIII книги. Узлы, предыстории и странности духа машины лежат в компендиуме «Повелители Ночи» — перетащите их на лист корабля.</p>
        <h3>Охота в пустоте</h3><ol class="nlg-steps">${(F.hunt || []).map(([n, t]) => `<li><b>${esc(n)}.</b> ${md(t).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ol>
        <p class="nlg-note"><i class="fa-solid fa-circle-info"></i> Ужас пустоты считается на вкладке «Бой» листа корабля (панель «Охота в пустоте»): там же «Вопль в эфире», Клетки Распятых и Отсеки Похитителей, а Абордаж сам учитывает Ужас пустоты.</p>
        <h3>Известные корабли</h3>${tbl(["Корабль", "Класс", "История"], F.ships || [])}
        <h3>Узлы Легиона</h3>${tbl(["Узел", "Корпуса", "P / SPC / SP / R", "Что даёт"], (F.components || []).map(c => [`**${c.name}**${c.upgrade ? " (улучшение)" : ""}`, c.hulls, `${c.power} / ${c.space} / ${c.sp} / ${c.r}`, c.text]))}
        <h3>Предыстория корабля</h3>${tbl(["d10", "Предыстория", "Эффект"], (F.backgrounds || []).map(r => [r.roll, `**${r.name}**`, r.text]))}
        <h3>Странности духа машины</h3>${tbl(["d10", "Странность", "Эффект"], (F.quirks || []).map(r => [r.roll, `**${r.name}**`, r.text]))}`;
    }
    if (S === "necro") {
      const R = NL.necroRules || {}, E = NL.elites.find(e => /Некрокузнец/.test(e.name));
      return `<h2>Некрокузнец</h2><p class="nlg-lead">Элитный Архетип гл. VI: Расхититель Гробниц. Стадии ведутся на вкладке НОЧЬ (карточка «Стадии Некрокузнеца» — там же Взломанный Протокол, Живой Металл и способности Стадий); импланты лежат в компендиуме имплантов («Гробничная кибернетика»), Таинства Криптеков — в компендиуме Техночудес.</p>
        ${(E?.traits || []).map(([n, t]) => `<div class="nlg-edict"><b>${esc(n)}.</b> ${md(t).replace(/^<p>|<\/p>$/g, "")}</div>`).join("")}
        <h3>Стадии</h3>${tbl(["Стадия", "Цена", "Требования", "Образец", "Что даёт"], NL.necroStages.map(x => [`**${x.stage}. ${x.name}**`, `${x.xp} xp`, x.req, x.sample, x.gain]))}
        <ul class="nlg-list">${NL.necroStages.filter(x => x.text).map(x => `<li><b>Стадия ${x.stage} — ${esc(x.name)}.</b> ${md(x.text).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ul>
        <div class="nlg-edict"><b>Фрейм Расхитителя Гробниц.</b> ${md(NL.necroFrame).replace(/^<p>|<\/p>$/g, "")}</div>
        ${R.genes ? `<div class="nlg-edict"><b>Геносемя и наследие Астартес.</b> ${md(R.genes).replace(/^<p>|<\/p>$/g, "")}</div>` : ""}
        <h3>Кибернетика Гробничных Миров</h3><div class="nlg-md">${md(R.cyber)}</div>
        ${tbl(["Имплант", "R", "Место", "Что делает"], (NL.necroImplants || []).map(i => [`**${i.name}**`, String(i.r), i.slot, i.text]))}
        <h3>Таинства Криптеков</h3><div class="nlg-md">${md(R.rites)}</div>
        ${tbl(["Таинство", "Действие · Тест", "Цена", "Поддержание · Дальность", "Эффект"], (NL.necroRites || []).map(r => [`**${r.name}**`, `${r.action} · ${r.test}`, `${r.energy}⚡ ${r.cognition}⚙`, `${r.sustain} · ${r.range}`, `*${r.types}.* ${r.text}`]))}
        <h3>Притворство</h3><div class="nlg-md">${md(R.pretense)}</div>`;
    }
    if (S === "heritage") {
      const c = NL.cloaked || {};
      return `<h2>Наследие Легиона</h2><p class="nlg-lead">Что получает каждый сын Нострамо по крови (гл. III).</p>
        <ul class="nlg-list">${NL.heritage.map(([n, b]) => `<li><b>${esc(n)}.</b> ${md(b).replace(/^<p>|<\/p>$/g, "")}</li>`).join("")}</ul>
        <h3>Происхождение</h3>${tbl(["d10", "Происхождение", "Эффект"], NL.origins.map(o => [o.roll, `**${o.name}**`, o.text]))}
        <h2>Приёмные Сыны</h2><div class="nlg-md">${md(c.md)}</div>
        <div class="nlg-edict"><b>Кровавое Крещение.</b> ${esc(c.baptism)}</div>
        <h3>Путь во тьму</h3>${tbl(["d10", "Путь", "Эффект"], (c.origins || []).map(o => [o.roll, `**${o.name}**`, o.text]))}`;
    }
    if (S === "terror") {
      const T = NL.terror;
      return `<h2>Ужас сцены</h2><p class="nlg-lead">Шкала 0–10 на сцену. Растёт от действий Повелителей Ночи, гаснет на 1 в Раунд без нового ужаса.</p>
        <h3>Пороги</h3><ul class="nlg-list">${T.thresholds.map(([n, t]) => `<li><b>${n}+.</b> ${esc(t)}</li>`).join("")}</ul>
        <h3>Действия ужаса</h3>${tbl(["Действие", "Тест", "Ужас"], T.actions.map(x => [`**${x.name}.** ${x.what}`, x.test, `+${x.terror}`]))}
        <h3>Трата Ужаса</h3><p>${esc(T.spend)}</p>
        <p class="nlg-note"><i class="fa-solid fa-circle-info"></i> Виджет «НОЧЬ» открывается кнопкой с луной на левой панели инструментов.</p>`;
    }
    if (S === "judge") return `<h2>Приговор</h2><div class="nlg-md">${md(strip(NL.terror.sentence))}</div>
        <h2>Трофеи</h2><p>${esc(NL.terror.trophies)}</p><h2>Прозвище</h2><p>${esc(NL.titleRule)}</p>`;
    if (S === "hunt") return `<h2>Охота</h2><div class="nlg-md">${md(strip(NL.terror.hunt))}</div>
        <h2>Тьма</h2>${tbl(["Свет", "Атаки", "Повелитель Ночи"], NL.terror.darkness)}`;
    if (S === "visions") return `<h2>Видения Кёрза</h2><p class="nlg-lead">Рок Ночного Призрака: бросок d10 раз в сессию. Только кровь Нострамо (и Призванный Видением).</p>
        ${tbl(["d10", "Видение", "Что оно значит"], NL.visions.map(v => [String(v.roll), `**${v.name}**`, v.text]))}`;
    if (S === "paths") return `<h2>Три Пути</h2><p class="nlg-lead">Путь следует из мировоззрения персонажа: Хаосит — Путь Хаоса, Ренегат — Путь Ренегата, Лоялист — Путь Трона.</p>
        ${["chaos", "renegade", "loyal"].map(k => `<h3>${esc(NL.paths[k].title)}</h3><div class="nlg-md">${md(NL.paths[k].md)}</div>`).join("")}
        <h3>Смена Пути</h3>${tbl(["Переход", "Условие", "Последствия"], NL.pathShifts)}`;
    if (S === "talents") {
      const groups = [...new Set(NL.talents.map(t => t.group))];
      const own = (t) => a && hasTalent(a, t.name.split(" / ")[0]);
      return `<h2>Таланты Повелителей Ночи</h2><p class="nlg-lead">Требуют культуры «Тактика Террора» (кровь Нострамо или Приёмные Сыны); Таланты Рока — проклятья крови.${a ? ` <span class="own">●</span> — есть у ${esc(a.name)}.` : ""}</p>
        ${groups.map(g => `<h3>${esc(g)}</h3><div class="nlg-tals">${NL.talents.filter(t => t.group === g).map(t => `<div class="nlg-tal ${own(t) ? "own" : ""}">
          <div><b>${esc(t.name)}</b><em>Ур. ${t.tier} · ${esc(t.requirement)}</em></div><p>${esc(t.benefit)}</p></div>`).join("")}</div>`).join("")}
        <h3>Элитные Архетипы</h3><ul class="nlg-list">${NL.elites.map(e => `<li><b>${esc(e.name)}</b> — ${esc(e.req)}${e.lore ? `. <i>${esc(e.lore)}</i>` : ""}</li>`).join("")}</ul>`;
    }
    if (S === "factions") {
      const cats = [...new Set(NL.factions.list.map(x => x.category))];
      const list = NL.factions.list.filter(x => !this.facCat || x.category === this.facCat);
      return `<h2>Ночь против Галактики</h2>${tbl(["Отношение", "Модификатор", "Суть"], NL.factions.relations)}
        ${Object.entries(NL.factions.general || {}).map(([k, v]) => `<div class="nlg-edict"><b>${esc(k)}.</b> ${esc(v)}</div>`).join("")}
        <div class="nlg-row"><label>Категория</label><select class="nlg-fac-pick"><option value="">Все</option>${cats.map(c => `<option ${c === this.facCat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        ${list.map(x => `<div class="nlg-fac"><div><b>${esc(x.name)}</b><em>${esc(x.relation)}</em></div><p>${esc(x.lore)}</p>${x.rule ? `<p class="rule"><b>${esc(x.rule[0])}.</b> ${esc(x.rule[1])}</p>` : ""}</div>`).join("")}`;
    }
    if (S === "bands") {
      const W = NL.warbands.tables;
      return `<h2>Варбанды</h2><p class="nlg-lead">Три броска d10: происхождение, вожак, тайна.${game.user.isGM ? "" : " Генератор доступен ГМу."}</p>
        ${game.user.isGM ? `<p><button type="button" data-nlg-band><i class="fa-solid fa-dice-d10"></i> Бросить банду (шёпотом ГМу)</button></p>` : ""}
        <h3>Происхождение банды</h3>${tbl(["d10", "Происхождение", "Особенность"], W.origin || [])}
        <h3>Вожак</h3>${tbl(["d10", "Вожак", "Слабость"], W.leader || [])}
        <h3>Тайна банды</h3>${tbl(["d10", "Тайна", "Последствия"], (W.secret || []).map(r => r.length > 2 ? r : [...r, ""]))}
        <h3>Известные банды</h3>${tbl(["Банда", "Вождь", "Суть"], NL.warbands.other)}`;
    }
    if (S === "tongue") return `<h2>Нострамский</h2><p class="nlg-lead">Каноничные фразы из романов Аарона Дембски-Боудена.</p>
        ${tbl(["Нострамский", "Перевод", "Когда говорят"], NL.nostraman)}`;
    return "";
  }
}

/** Открыть Кодекс (на разделе) — одно окно на клиента. */
export function openNightGuide({ section, actor } = {}) {
  const cur = foundry.applications.instances.get("wh-nl-guide");
  if (cur) {
    if (section) cur.section = section;
    if (actor) cur.actor = actor;
    cur.render({ force: true });
    cur.bringToFront?.();
    return cur;
  }
  const app = new NightGuide({ section, actor });
  app.render({ force: true });
  return app;
}

/** Генератор банды (гл. IX): три d10 → карточка шёпотом ГМу. */
export async function rollWarband() {
  const NL = await nlData();
  const { nightCard } = await import("./boot.mjs");
  const pick = (table, r) => table.find(([k]) => { const [x, y = x] = String(k).split(/[–-]/).map(Number); return r >= x && r <= y; });
  const rolls = [], rows = [];
  for (const [key, label] of [["origin", "Происхождение"], ["leader", "Вожак"], ["secret", "Тайна"]]) {
    const r = await new Roll("1d10").evaluate(); rolls.push(r);
    const row = pick(NL.warbands.tables[key] || [], r.total);
    rows.push(`<p><b>${label} (${r.total}):</b> ${esc(row?.[1] || "—")}${row?.[2] ? ` <i>— ${esc(row[2])}</i>` : ""}</p>`);
  }
  ChatMessage.create({ rolls, whisper: ChatMessage.getWhisperRecipients("GM").map(u => u.id), content: nightCard("Банда Повелителей Ночи", rows.join("")) });
}
