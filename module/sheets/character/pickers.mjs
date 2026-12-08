// module/sheets/character/pickers.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { ALIGN_LABEL, CHAR_APTITUDES, aptitudeCat, charAptitudeSet, dynamicAptKind, resolveTalentAptitudes, specialTalentCostXP, talentApts, talentCostXP, virtueCatForItem } from "../../constants/advancement.mjs";
import { APTITUDES, CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { IMPL_CAT } from "../helpers/combat-gear.mjs";
import { cultureCat } from "../../constants/legions.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../../constants/skills.mjs";
import { actorEliteList } from "../../helpers/elites.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { psyRatingTalentCost } from "../../helpers/toad-rules.mjs";
import { affilEntry } from "../../loyalists/throne.mjs";
import { talentReqRows } from "./elite-become.mjs";
import { Dialog, TALENT_ALIAS, TALENT_CHOICE_SEP, ruSpec, ruTalentEntry, describeTalentEntry, cultFxOf, centerPicker, pickerPos } from "./shared.mjs";
import { esc } from "../../helpers/html.mjs";
import { cleanNorm } from "../../helpers/utils.mjs";

const IMPL_QUAL_LABEL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };

function normImplantName(s) {
  return String(s || "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function sameBilingualImplant(a, b) {
  const na = normImplantName(a);
  const nb = normImplantName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const halves = (raw) => String(raw || "").split("/").map(normImplantName).filter(Boolean);
  const ha = halves(a), hb = halves(b);
  return ha.some(p => hb.includes(p));
}

function pickerAffilFriendly(actor, name) {
  const raw = String(actor?.system?.loyalAffil || "");
  const idx = raw.indexOf(":");
  if (idx < 0 || !name) return false;
  const entry = affilEntry(raw.slice(0, idx), raw.slice(idx + 1));
  if (!entry?.friendly) return false;
  const low = String(name).toLowerCase();
  return String(entry.friendly).split(",").map(s => s.trim().toLowerCase()).filter(Boolean)
    .some(tok => low.includes(tok) || tok.includes(low.split(" / ")[0].trim()));
}

export class PickerMixin {
  /** Создаёт Черты из списка {name,benefit,rating,hasRating,effects}, пропуская существующие по имени. */
  async _createTraitsFromList(list, source = "") {
    if (!Array.isArray(list) || !list.length) return 0;
    const existing = new Set(this.actor.items.filter(i => i.type === "trait").map(i => i.name));
    const toCreate = list.filter(t => t?.name && !existing.has(t.name)).map(t => ({
      name: t.name,
      type: "trait",
      system: {
        benefit:   t.benefit || "",
        source,
        hasRating: t.hasRating || false,
        rating:    t.rating || 0,
        effects: { charBonusStat:"", charBonusValue:0, armourAll:0, fearRating:0, sizeMod:0, ...(t.effects || {}) }
      }
    }));
    if (toCreate.length) await this.actor.createEmbeddedDocuments("Item", toCreate);
    return toCreate.length;
  }

  /** Разбивает строку по запятым верхнего уровня (запятые внутри скобок не режут). */
  _splitTopLevel(str) {
    const out = []; let depth = 0, cur = "";
    for (const ch of String(str)) {
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out.map(s => s.trim()).filter(Boolean);
  }

  /**
   * Создаёт Таланты по списку имён. Полное описание/уровень/Бог подтягивается из
   * библиотеки талантов по совпадению английской части имени; скобочная часть
   * («Resistance (Cold, Heat)») идёт в Специализацию. Дубликаты — по имени+спец.
   */
  async _createTalentsFromList(list, source = "") {
    if (!Array.isArray(list) || !list.length) return 0;
    const keyOf    = (n, s) => `${n}|${s || ""}`;
    const existing = new Set(this.actor.items.filter(i => i.type === "talent")
      .map(i => keyOf(i.name, i.system?.specialization)));
    let lib = [];
    try {
      const pack = game.packs.get("warhammer-dbc.talents");
      if (pack) lib = await packDocs(pack.collection);
    } catch(e) { /* библиотека недоступна — создадим заглушки */ }
    // Точка/точка с запятой в конце записи — пунктуация списка архетипа, а не часть
    // имени. Без очистки последний талант не находился в компендиуме и становился
    // непереведённой заглушкой («Light Sleeper.»).
    const clean = s => String(s || "").replace(/[.;]+$/g, "").trim();
    const byEng = new Map();
    for (const d of lib) byEng.set(cleanNorm(d.name.split("/")[0]), d);
    const toCreate = [];
    const seen = new Set();
    for (const raw of list) {
      if (!raw) continue;
      const cleaned  = clean(raw);
      const m        = cleaned.match(/^([^(]+?)\s*(?:\(([^)]*)\))?\s*$/);
      const baseName = clean(m ? m[1] : cleaned);
      const spec     = (m && m[2]) ? m[2].trim() : "";
      const hit      = byEng.get(cleanNorm(baseName)) || byEng.get(TALENT_ALIAS[cleanNorm(baseName)] || "\0");
      const fullName = hit ? hit.name : cleaned;
      const key      = keyOf(fullName, spec);
      if (existing.has(key) || seen.has(key)) continue;
      seen.add(key);
      if (hit) {
        const sys = hit.toObject().system;   // копия исходных данных (system — модель данных, deepClone её не клонирует)
        if (spec) sys.specialization = spec;
        if (source) sys.notes = `Стартовый талант: ${source}`;
        toCreate.push({ name: fullName, type: "talent", img: hit.img, system: sys });
      } else {
        toCreate.push({ name: cleaned, type: "talent", system: {
          tier: 1, specialization: spec,
          benefit: source ? `Стартовый талант (${source}) — уточните выбор вручную.` : ""
        }});
      }
    }
    if (toCreate.length) await this.actor.createEmbeddedDocuments("Item", toCreate);
    return toCreate.length;
  }

  /**
   * Применяет стартовые таланты (список строк/строк-через-запятую). Записи-выборы
   * «X или Y» и «(любые N)» собираются в один диалог выбора; всё остальное
   * создаётся сразу. Возвращает число созданных талантов.
   */
  async _buildStartingTalentPlan(rawList) {
    const entries = [];
    for (const r of (rawList || [])) for (const e of this._splitTopLevel(String(r))) entries.push(e);
    // Ассигнования опыта и счётчики — не предметы, но мастер показывает их отдельно.
    const real = entries.filter(e => !/\d\s*(xp|хр)/i.test(e) && !/талант/i.test(e));
    const special = entries.filter(e => !real.includes(e));

    // Опции специализаций берём из библиотеки талантов.
    let lib = [];
    try { const p = game.packs.get("warhammer-dbc.talents"); if (p) lib = await packDocs(p.collection); } catch(e) {}
    const clean  = s => String(s || "").replace(/[.;]+$/g, "").trim();
    const byEng  = new Map(); for (const d of lib) byEng.set(cleanNorm(d.name.split("/")[0]), d);
    const find   = base => byEng.get(cleanNorm(base)) || byEng.get(TALENT_ALIAS[cleanNorm(base)] || "\0");
    const optsOf = base => {
      const s = find(base)?.system?.specialization || "";
      if (!s || /люб|кажд|для каждого|организац/i.test(s)) return null;
      return s.split(",").map(x => ruSpec(x.trim())).filter(Boolean);
    };

    const fixed = [], choices = [];
    for (const e of real) {
      if (TALENT_CHOICE_SEP.test(e)) {
        const options = e.split(TALENT_CHOICE_SEP).map(s => s.trim()).filter(Boolean);
        choices.push({ type: "or", raw: e, options, optionInfo: options.map(o => describeTalentEntry(o, lib)) });
      } else {
        const m = clean(e).match(/^(.*?)\s*\(([^)]*)\)\s*$/);
        if (m && /люб/i.test(m[2])) {
          const count = parseInt((m[2].match(/\d+/) || ["1"])[0], 10) || 1;
          const base = clean(m[1]);
          choices.push({ type: "wild", raw: e, base, count, opts: optsOf(m[1]), baseInfo: describeTalentEntry(base, lib) });
        } else fixed.push(e);
      }
    }
    return { fixed, fixedInfo: fixed.map(f => describeTalentEntry(f, lib)), choices, special };
  }

  async _applyStartingTalents(rawList, source = "", talentPicks = null) {
    const plan = await this._buildStartingTalentPlan(rawList);
    if (!plan.fixed.length && !plan.choices.length) return 0;
    const chosen = talentPicks ?? await this._promptTalentChoices(plan.choices, ruTalentEntry);
    return await this._createTalentsFromList([...plan.fixed, ...chosen], source);
  }

  /**
   * Пикер добавления Талантов/Черт прямо с листа (без лазания в компендиум).
   * Группировка по типам корбука (папки компендиума, стр. 62-105) + Аэльдари.
   * Поиск, раскрытие описания стрелкой, добавление по «＋». kind: "talent"|"trait".
   */
  async _openItemPicker(kind) {
    const PACKS = { trait: "warhammer-dbc.traits", mutation: "warhammer-dbc.mutations",
                    talent: "warhammer-dbc.talents" };
    const packName = PACKS[kind] || PACKS.talent;
    const pack = game.packs.get(packName);
    if (!pack) return ui.notifications.warn(`Компендиум не найден: ${packName}`);
    const docs = await packDocs(pack.collection);

    // Группировка по папкам (учёт родителя) + порядок по folder.sort (порядок корбука).
    const groups = new Map();
    for (const d of docs) {
      const f = d.folder;
      const parent = f?.folder?.name || "";
      const label  = f ? (parent ? `${parent} · ${f.name}` : f.name) : "Прочее";
      const sort   = (f?.folder?.sort ?? 900000) * 1000 + (f?.sort ?? 0);
      if (!groups.has(label)) groups.set(label, { sort, items: [], parent: parent || (f?.name ?? "Прочее") });
      groups.get(label).items.push(d);
    }
    const ordered = [...groups.entries()].sort((a, b) => a[1].sort - b[1].sort || a[0].localeCompare(b[0], "ru"));
    const kindLabel = kind === "trait" ? "черты" : (kind === "mutation" ? "мутации" : "таланта");
    // Склонности, имеющиеся таланты/черты и элитные архетипы — для авто-цены и проверки требований (стр. 23-24).
    const charApts = charAptitudeSet(this.actor.system.aptitudes);
    const actorElites = actorEliteList(this.actor);
    const actorElitesLow = actorElites.map(n => n.toLowerCase());
    const ownedItemNames = new Set((this.actor.items || [])
      .filter(i => i.type === "talent" || i.type === "trait")
      .flatMap(i => {
        const p = String(i.name || "").split("/")[0].trim().toLowerCase();
        return [p, p.replace(/\s*\([^)]*\)\s*$/, "").trim()];
      }).filter(Boolean));
    const allTalentNames = kind === "talent"
      ? new Set(docs.flatMap(d => {
          const p = String(d.name || "").split("/")[0].trim().toLowerCase();
          return [p, p.replace(/\s*\([^)]*\)\s*$/, "").trim()];
        }).filter(Boolean))
      : new Set();
    const reqOpts = { talentNames: allTalentNames, ownedTalents: ownedItemNames, actorElites: actorElitesLow };
    const reqCache = new Map();

    const body = ordered.map(([label, g]) => {
      const rows = g.items
        .sort((a, b) => ((a.system.tier || 0) - (b.system.tier || 0)) || a.name.localeCompare(b.name, "ru"))
        .map(d => {
          const enKey = String(d.name || "").split("/")[0].trim().toLowerCase();
          const isOwned = kind === "talent" && ownedItemNames.has(enKey);
          const tier = (kind === "talent" && d.system.tier) ? `<span class="pick-tier">Ур.${d.system.tier}</span>` : "";
          const ben  = esc(d.system.benefit || d.system.description || "—").replace(/\n/g, "<br>");
          const reqRows = kind === "talent" ? talentReqRows(d, this.actor, reqOpts) : [];
          if (kind === "talent") reqCache.set(d.id, reqRows);
          const failedReqs = reqRows.filter(r => r.ok === false);
          const reqOk = failedReqs.length === 0;
          const isMyElite = kind === "talent" && /^Элитный\s+архетип\s*:/i.test(String(d.system.specialization || "")) && reqRows.some(r => r.isElite && r.ok === true);

          let cost = "";
          let metaBadges = "";
          let reqSubHtml = "";
          let descReqHtml = "";
          if (kind === "talent") {
            const rawApts = (d.system.aptitudes || []).filter(Boolean);
            const aptLabels = rawApts.map(a => APTITUDES[a] || a);
            const godLabel = String(d.system.god || "").trim();
            const dyn = dynamicAptKind(d.name);
            const cultCat = cultureCat("talent", d.name, d.folder?.name ?? d.folder, cultFxOf(this.actor))
              || (pickerAffilFriendly(this.actor, d.name) ? "ally" : null)
              || virtueCatForItem(this.actor, godLabel);
            if (dyn) {
              const range = this._dynamicTalentCostRange(d, charApts, dyn);
              cost = `<span class="pick-cost cost-dyn" data-tooltip="Склонности «как у ${dyn === "char" ? "Характеристики" : "Навыка"}» — цена зависит от выбора при покупке (стр. 62)">${range} XP</span>`;
            } else {
              const cat = cultCat || aptitudeCat(charApts, rawApts);
              const toadXp = psyRatingTalentCost(this.actor, d.name);
              const specXp = specialTalentCostXP(this.actor, d.name);
              const xp  = toadXp ?? specXp ?? talentCostXP(d.system.tier, rawApts, charApts, cultCat);
              cost = toadXp != null
                ? `<span class="pick-cost cost-${cat}" data-tooltip="«Жабья Книга Псайкеров»: 200 xp × PR, на который продвигается псайкер">${xp} XP</span>`
                : specXp != null
                  ? `<span class="pick-cost cost-ally" data-tooltip="Особая цена таланта по правилам корбука (стр. 66)">${xp} XP</span>`
                  : `<span class="pick-cost cost-${cat}" data-tooltip="${ALIGN_LABEL[cat]} — совпадений склонностей: ${talentApts(rawApts).filter(a=>charApts.has(a)).length}${rawApts.length ? "" : " (склонностей нет — считается «Общая»)"}">${xp} XP</span>`;
            }
            const mParts = [];
            if (godLabel) mParts.push(`<span class="pick-tag pick-tag-god">${esc(godLabel)}</span>`);
            if (aptLabels.length) mParts.push(`<span class="pick-tag pick-tag-apt">${esc(aptLabels.join(", "))}</span>`);
            else mParts.push(`<span class="pick-tag pick-tag-apt">Общая</span>`);
            metaBadges = mParts.join("");

            if (reqRows.length) {
              const chips = reqRows.map(r => {
                const st = r.ok === true ? "ok" : r.ok === false ? "bad" : "gm";
                const sym = r.ok === true ? "✓" : r.ok === false ? "✗" : "◆";
                const hv = r.have ? ` <em>(${esc(r.have)})</em>` : "";
                return `<span class="pick-req-chip ${st}" data-tooltip="${r.ok === true ? "Требование выполнено" : r.ok === false ? "Требование не выполнено" : "Проверяет ГМ"}">${sym} ${esc(r.text)}${hv}</span>`;
              }).join("");
              reqSubHtml = `<div class="pick-req-bar"><span class="pick-req-lbl">Треб.:</span>${chips}</div>`;
              descReqHtml = `<div class="pick-desc-meta"><div><b>Требования:</b> ${chips}</div><div><b>Склонности:</b> ${esc(aptLabels.length ? aptLabels.join(", ") : "Общая (нейтральный)")}${godLabel ? ` · <b>Бог / Добродетель:</b> ${esc(godLabel)}` : ""}</div></div>`;
            } else {
              reqSubHtml = `<div class="pick-req-bar is-none"><span class="pick-req-lbl">Без требований</span>${metaBadges}</div>`;
              descReqHtml = `<div class="pick-desc-meta"><div><b>Требования:</b> нет</div><div><b>Склонности:</b> ${esc(aptLabels.length ? aptLabels.join(", ") : "Общая (нейтральный)")}${godLabel ? ` · <b>Бог / Добродетель:</b> ${esc(godLabel)}` : ""}</div></div>`;
            }
          } else if (d.system.requirement) {
            reqSubHtml = `<div class="pick-req-bar"><span class="pick-req-lbl">Треб.:</span><span class="pick-req-chip gm">${esc(d.system.requirement)}</span></div>`;
          }

          // «Стог» для поиска: название + группа + требования + склонности + бог.
          const hay = [d.name, label, d.system.requirement, d.system.god, d.system.specialization, d.system.tier ? `ур.${d.system.tier} ур${d.system.tier}` : "", ...(d.system.aptitudes || [])].filter(Boolean).join(" ").toLowerCase();
          const rowCls = ["pick-row", isOwned ? "pick-row-owned" : "", (kind === "talent" && !reqOk) ? "pick-row-locked" : ""].filter(Boolean).join(" ");
          const addTip = kind === "talent" && !reqOk
            ? `Не выполнены требования: ${failedReqs.map(r => r.text).join(", ")} (клик — подтвердить покупку по решению ГМа)`
            : "Купить и добавить на лист";
          return `<div class="${rowCls}" data-name="${esc(String(d.name).toLowerCase())}" data-hay="${esc(hay)}" data-req-ok="${reqOk ? "1" : "0"}" data-owned="${isOwned ? "1" : "0"}" data-my-elite="${isMyElite ? "1" : "0"}">
            <div class="pick-head">
              <button type="button" class="pick-exp" data-tooltip="Показать описание">▸</button>
              <span class="pick-name" data-tooltip="Раскрыть">${esc(d.name)}</span>${isOwned ? `<span class="pick-owned">✓ Изучен</span>` : ""}${reqRows.length ? metaBadges : ""}${tier}${cost}
              <button type="button" class="pick-add${kind === "talent" && !reqOk ? " is-locked" : ""}" data-id="${d.id}" data-tooltip="${esc(addTip)}">＋</button>
            </div>
            ${reqSubHtml}
            <div class="pick-desc" style="display:none;">${descReqHtml}<div class="pick-desc-body">${ben}</div></div>
          </div>`;
        }).join("");
      return `<div class="pick-group" data-group="${esc(label)}" data-parent="${esc(g.parent)}"><div class="pick-group-head" data-tooltip="Свернуть / развернуть"><span class="pick-caret">▾</span>${esc(label)} <span class="pick-count">${g.items.length}</span></div><div class="pick-group-body">${rows}</div></div>`;
    }).join("");
    // Фильтр по группам: верхний уровень (целиком) и подгруппы.
    const parents = new Map();
    for (const [label, g] of ordered) { if (!parents.has(g.parent)) parents.set(g.parent, []); parents.get(g.parent).push(label); }
    const grpOptions = [`<option value="">Все группы</option>`, ...[...parents].map(([par, labels]) =>
      labels.length === 1 && labels[0] === par ? `<option value="g:${esc(par)}">${esc(par)}</option>`
        : `<optgroup label="${esc(par)}"><option value="p:${esc(par)}">${esc(par)} — все</option>${labels.map(l => `<option value="g:${esc(l)}">${esc(l.replace(par + " · ", ""))}</option>`).join("")}</optgroup>`)].join("");
    const availSelect = kind === "talent"
      ? `<select class="pick-avail" data-tooltip="Фильтр по требованиям и элитным архетипам">
          <option value="">Все таланты</option>
          <option value="ready">Доступные мне (✓)</option>
          ${actorElites.length ? `<option value="my-elite">Мои элитки (${esc(actorElites.join(", "))})</option>` : ""}
          <option value="unowned">Ещё не изученные</option>
        </select>`
      : "";

    const content = `<div class="wh-item-picker">
      <div class="pick-top">
        <input type="text" class="pick-search" placeholder="Поиск ${kindLabel}: название, требования, группа, склонность…"/>
        <select class="pick-grp" data-tooltip="Показать только группу">${grpOptions}</select>
        ${availSelect}
        <button type="button" class="pick-custom" data-tooltip="Создать свой ${kindLabel} с нуля">＋ Своё</button>
      </div>
      <div class="pick-list">${body || "<em>Пусто</em>"}</div>
    </div>`;

    new Dialog({
      title: kind === "trait" ? "Добавить черту" : (kind === "mutation" ? "Добавить мутацию / Дар" : "Покупка таланта — требования и цена XP"),
      content,
      buttons: { close: { label: "Закрыть" } },
      default: "close",
      render: html => {
        centerPicker(html);
        // Своё с нуля — пустой предмет + открыть его лист.
        html.find(".pick-custom").on("click", async ev => {
          ev.preventDefault();
          const item = await Item.create({ name: kind === "trait" ? "Новая черта" : (kind === "mutation" ? "Новая мутация" : "Новый талант"), type: kind }, { parent: this.actor });
          item?.sheet?.render(true);
        });
        html.find(".pick-add").on("click", async ev => {
          ev.preventDefault(); ev.stopPropagation();
          const d = docs.find(x => x.id === ev.currentTarget.dataset.id);
          if (!d) return;
          if (kind === "talent") {
            const unmet = (reqCache.get(d.id) || []).filter(r => r.ok === false);
            if (unmet.length) {
              const ok = await Dialog.confirm({
                title: "Не выполнены требования таланта",
                content: `<p>Для покупки <b>${esc(d.name)}</b> не выполнены требования:</p>
                  <ul>${unmet.map(r => `<li><b>${esc(r.text)}</b>${r.have ? ` (сейчас: ${esc(r.have)})` : ""}</li>`).join("")}</ul>
                  <p>Всё равно купить талант (по решению ГМа)?</p>`
              });
              if (!ok) return;
            }
          }
          const obj = d.toObject();
          if (kind === "talent") {
            // Авто-цена по склонностям; помечаем как купленный (учитывается в Опыте).
            obj.system = obj.system || {};
            const dyn = dynamicAptKind(d.name);
            if (dyn) {
              const pick = await this._promptDynamicAptTalent(d, dyn, charApts);
              if (!pick) return;
              obj.system.specialization = pick.label;
              obj.system.aptitudes      = pick.apts;
              obj.system.aptSource      = pick.key;
              obj.system.cost           = pick.cost;
              if (dyn === "char") {
                obj.system.effects = { ...(obj.system.effects || {}), charBonusStat: pick.key };
              }
            } else {
              const cultCat = cultureCat("talent", d.name, d.folder?.name ?? d.folder, cultFxOf(this.actor))
                || (pickerAffilFriendly(this.actor, d.name) ? "ally" : null)
                || virtueCatForItem(this.actor, d.system.god);
              obj.system.cost = psyRatingTalentCost(this.actor, d.name) ?? specialTalentCostXP(this.actor, d.name) ?? talentCostXP(d.system.tier, d.system.aptitudes || [], charApts, cultCat);
            }
            obj.system.purchased = true;
          }
          await this.actor.createEmbeddedDocuments("Item", [obj]);
          ui.notifications.info(kind === "talent" && obj.system?.cost
            ? `Куплено: ${d.name} (−${obj.system.cost} XP)` : `Добавлено: ${d.name}`);
          ev.currentTarget.closest(".pick-row")?.classList.add("just-added");
        });
        const toggle = row => {
          const desc = row.querySelector(".pick-desc");
          const exp  = row.querySelector(".pick-exp");
          const open = desc.style.display !== "none";
          desc.style.display = open ? "none" : "block";
          exp.textContent = open ? "▸" : "▾";
        };
        html.find(".pick-exp").on("click", ev => { ev.preventDefault(); toggle(ev.currentTarget.closest(".pick-row")); });
        html.find(".pick-name").on("click", ev => toggle(ev.currentTarget.closest(".pick-row")));
        // Поиск + фильтр группы + фильтр доступности.
        const applyFilter = () => {
          const q = String(html.find(".pick-search").val() || "").toLowerCase().trim();
          const words = q.split(/\s+/).filter(Boolean);
          const g = String(html.find(".pick-grp").val() || "");
          const avail = String(html.find(".pick-avail").val() || "");
          html.find(".pick-group").each((_, gr) => {
            const inGrp = !g || (g.startsWith("p:") ? gr.dataset.parent === g.slice(2) : gr.dataset.group === g.slice(2));
            const grpHit = words.length && words.every(w => (gr.dataset.group || "").toLowerCase().includes(w));
            let shown = 0;
            gr.querySelectorAll(".pick-row").forEach(r => {
              const availOk = !avail
                || (avail === "ready" && r.dataset.reqOk === "1")
                || (avail === "my-elite" && r.dataset.myElite === "1")
                || (avail === "unowned" && r.dataset.owned !== "1");
              const ok = inGrp && availOk && (!words.length || grpHit || words.every(w => (r.dataset.hay || r.dataset.name || "").includes(w)));
              r.classList.toggle("pick-hidden", !ok); if (ok) shown++;
            });
            gr.style.display = shown ? "" : "none";
            const cnt = gr.querySelector(".pick-count"); if (cnt) cnt.textContent = (words.length || g || avail) ? `${shown}` : `${gr.querySelectorAll(".pick-row").length}`;
            if (words.length || g || avail) gr.classList.remove("pick-collapsed");
          });
        };
        html.find(".pick-search").on("input", applyFilter);
        html.find(".pick-grp").on("change", applyFilter);
        html.find(".pick-avail").on("change", applyFilter);
        html.find(".pick-group-head").on("click", ev => {
          const gr = ev.currentTarget.closest(".pick-group"); gr.classList.toggle("pick-collapsed");
          const c = gr.querySelector(".pick-caret"); if (c) c.textContent = gr.classList.contains("pick-collapsed") ? "▸" : "▾";
        });
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-item-picker-dialog"], ...pickerPos(720, 680) }).render(true);
  }

  /**
   * Список вариантов привязки для Mastery / Beyond Human (стр. 62) с ценой
   * каждого: талант наследует ОБЕ склонности выбранной Характеристики/Навыка.
   * @returns {{key,label,apts,cat,cost}[]} отсортировано по возрастанию цены
   */
  _dynamicTalentOptions(doc, kind, charApts) {
    const defs = { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF };
    const tier = doc.system?.tier || 3;
    const src  = kind === "char"
      ? Object.entries(CHAR_APTITUDES).map(([k]) => [k, CHARACTERISTICS[k]?.label || k.toUpperCase()])
      : [...Object.entries(SKILLS_DEF).map(([k, v]) => [k, v.label]),
         ...Object.entries(GROUP_SKILLS_DEF).map(([k, v]) => [k, `${v.label} (группа)`])];
    return src.map(([key, label]) => {
      const apts = resolveTalentAptitudes(doc.name, doc.system?.aptitudes || [], key, defs);
      const cat  = aptitudeCat(charApts, apts);
      return { key, label, apts, cat, cost: talentCostXP(tier, apts, charApts,
        cultureCat("talent", label, "", cultFxOf(this.actor))) };
    }).sort((a, b) => a.cost - b.cost || a.label.localeCompare(b.label, "ru"));
  }

  /** Компактная запись «мин–макс XP» для бейджа в пикере. */
  _dynamicTalentCostRange(doc, charApts, kind) {
    const opts = this._dynamicTalentOptions(doc, kind, charApts);
    if (!opts.length) return "?";
    const lo = opts[0].cost, hi = opts[opts.length - 1].cost;
    return lo === hi ? String(lo) : `${lo}–${hi}`;
  }

  /**
   * Диалог привязки Mastery / Beyond Human: выбор Характеристики или Навыка,
   * от которого талант берёт склонности (и, как следствие, цену).
   */
  _promptDynamicAptTalent(doc, kind, charApts) {
    const opts = this._dynamicTalentOptions(doc, kind, charApts);
    const what = kind === "char" ? "Характеристика" : "Навык";
    const rows = opts.map(o =>
      `<option value="${esc(o.key)}" data-cost="${o.cost}" data-cat="${o.cat}">
         ${esc(o.label)} — ${o.cost} XP (${ALIGN_LABEL[o.cat]})
       </option>`).join("");

    return new Promise(resolve => {
      new Dialog({
        title: `${doc.name}: выбор привязки`,
        content: `
          <div class="wh-dyn-apt">
            <p class="dyn-hint">Талант наследует склонности выбранн${kind === "char" ? "ой Характеристики" : "ого Навыка"}
               (стр. 62), поэтому от выбора зависит цена (стр. 23-24).</p>
            <div class="atk-dlg-row">
              <label>${what}:</label>
              <select id="dyn-apt-sel" class="pm-input pm-wide">${rows}</select>
            </div>
            <div class="dyn-preview" id="dyn-preview"></div>
          </div>`,
        buttons: {
          ok: {
            label: "Купить",
            callback: html => {
              const key = String(html.find("#dyn-apt-sel").val() || "");
              resolve(opts.find(o => o.key === key) || null);
            }
          },
          cancel: { label: "Отмена", callback: () => resolve(null) }
        },
        default: "ok",
        close: () => resolve(null),
        render: html => {
          const upd = () => {
            const o = opts.find(x => x.key === String(html.find("#dyn-apt-sel").val() || ""));
            if (!o) return;
            html.find("#dyn-preview").html(
              `<span class="pick-cost cost-${o.cat}">${o.cost} XP</span>
               <span class="dyn-apts">склонности: ${o.apts.map(a => APTITUDES[a] || a).join(" + ")}</span>`);
          };
          html.find("#dyn-apt-sel").on("change", upd);
          upd();
        }
      }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-dyn-apt-dialog"], width: 460 }).render(true);
    });
  }

  /** Диалог выбора для «или»/«любые N». Резолвится массивом строк-имён талантов. */
  _promptTalentChoices(choices, nameOf = (s => String(s))) {
    if (!choices || !choices.length) return Promise.resolve([]);
    const rows = choices.map((c, i) => {
      if (c.type === "or") {
        const opts = c.options.map(o => `<option value="${esc(o)}">${esc(nameOf(o))}</option>`).join("");
        return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">Выбор:</label><select class="wtc-sel" data-ci="${i}" data-cj="0">${opts}</select></div>`;
      }
      // wild
      let inputs = "";
      for (let j = 0; j < c.count; j++) {
        if (c.opts) {
          const opts = c.opts.map(o => `<option value="${esc(o)}">${o}</option>`).join("");
          inputs += `<select class="wtc-sel wtc-mini" data-ci="${i}" data-cj="${j}">${opts}</select>`;
        } else {
          inputs += `<input type="text" class="wtc-inp" data-ci="${i}" data-cj="${j}" placeholder="специализация"/>`;
        }
      }
      return `<div class="atk-dlg-row wtc-row"><label class="wtc-lbl">${nameOf(c.base)} <span class="wtc-x">×${c.count}</span></label><div class="wtc-inputs">${inputs}</div></div>`;
    }).join("");

    return new Promise(resolve => {
      new Dialog({
        title: "Выбор стартовых талантов",
        content: `<div class="wh-talent-choices"><p class="wtc-hint">Уточните таланты-выборы:</p>${rows}</div>`,
        buttons: {
          ok: {
            label: "Применить",
            callback: html => {
              const result = [];
              html.find("[data-ci]").each((_, el) => {
                const c = choices[Number(el.dataset.ci)];
                const v = String(el.value || "").trim();
                if (!v) return;
                result.push(c.type === "wild" ? `${c.base} (${v})` : v);
              });
              resolve(result);
            }
          }
        },
        default: "ok",
        close: () => resolve([])
      }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-talent-dialog"], width: 480 }).render(true);
    });
  }

  /**
   * Пикер СНАРЯЖЕНИЯ из компендиумов: оружие, броня, щиты, боеприпасы,
   * снаряжение и инструменты. В одном стиле с пикерами талантов и мутаций:
   * вкладки-категории, поиск, раскрытие описания, добавление по «＋».
   */
  async _openGearPicker() {
    const PACKS = [
      { id: "warhammer-dbc.weapons",   label: "Оружие" },
      { id: "warhammer-dbc.armor",     label: "Броня" },
      { id: "warhammer-dbc.shields",   label: "Силовые щиты" },
      { id: "warhammer-dbc.ammunition",label: "Боеприпасы" },
      { id: "warhammer-dbc.gear",      label: "Снаряжение" },
      { id: "warhammer-dbc.tools",     label: "Инструменты" },
      { id: "warhammer-dbc.implants",  label: "Импланты" }
    ];

    // Загружаем только существующие паки параллельно (важно для холодного кэша по Radmin VPN).
    const loaded = await Promise.all(PACKS.map(async p => {
      const pack = game.packs.get(p.id);
      if (!pack) return null;
      const docs = await packDocs(pack.collection);
      return docs.length ? { p, docs } : null;
    }));
    const groups = [];
    for (const entry of loaded) {
      if (!entry) continue;
      const { p, docs } = entry;
      // Внутри пака — разбивка по папкам компендиума (Стрелковое/Рукопашное/…).
      const byFolder = new Map();
      for (const d of docs) {
        const f = d.folder;
        const parent = f?.folder?.name || "";
        const label  = f ? (parent ? `${parent} · ${f.name}` : f.name) : "Прочее";
        if (!byFolder.has(label)) byFolder.set(label, []);
        byFolder.get(label).push(d);
      }
      groups.push({ pack: p, folders: [...byFolder.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], "ru")) });
    }
    if (!groups.length) return ui.notifications.warn("Компендиумы снаряжения не найдены.");

    // Краткая строка характеристик — чтобы выбирать, не открывая лист.
    const statLine = (d) => {
      const g = d.system || {};
      const bits = [];
      if (d.type === "weapon") {
        if (g.damage) bits.push(`${g.damage}${g.damageType ? " " + (DAMAGE_TYPES[g.damageType] || g.damageType) : ""}`);
        if (g.penetration) bits.push(`Проб. ${g.penetration}`);
        if (g.range)     bits.push(`${g.range}м`);
        const rof = [g.rof_single, g.rof_semi, g.rof_full].filter(x => x != null);
        if (rof.length && (g.rof_semi || g.rof_full)) bits.push(`RoF ${g.rof_single || "–"}/${g.rof_semi || "–"}/${g.rof_full || "–"}`);
      } else if (d.type === "armor") {
        bits.push(`AP ${g.head||0}/${g.body||0}/${g.leftArm||0}/${g.leftLeg||0}`);
        if (g.strengthBonus) bits.push(`S +${g.strengthBonus}`);
      } else if (d.type === "forcefield") {
        bits.push(`Щит ${g.ratingMin || 1}-${g.ratingMax || 0}`);
      } else if (d.type === "implant" || d.type === "cybernetic") {
        const catLbl = IMPL_CAT[g.category] ?? g.category;
        if (catLbl) bits.push(catLbl);
        const qLbl = IMPL_QUAL_LABEL[g.quality];
        if (qLbl) bits.push(qLbl);
      }
      if (g.weight) bits.push(`${g.weight}кг`);
      if (g.availability != null) bits.push(`R ${g.availability}`);
      return bits.join(" · ");
    };

    const rowHtml = (d) => `
      <div class="pick-row" data-name="${esc(String(d.name).toLowerCase())}">
        <div class="pick-head">
          <button type="button" class="pick-exp" data-tooltip="Показать описание">▸</button>
          <span class="pick-name" data-tooltip="Раскрыть">${esc(d.name)}</span>
          <span class="pick-req">${esc(statLine(d))}</span>
          <button type="button" class="pick-add" data-uuid="${d.uuid}" data-tooltip="Добавить на лист">＋</button>
        </div>
        <div class="pick-desc" style="display:none;">${esc(d.system?.special || d.system?.effect || d.system?.description || "—")}</div>
      </div>`;

    const tabs = groups.map((g, i) =>
      `<button type="button" class="gp-tab${i === 0 ? " is-on" : ""}" data-tab="${i}" data-hits="">${esc(g.pack.label)}</button>`).join("");
    const panes = groups.map((g, i) => `
      <div class="gp-pane" data-pane="${i}" style="${i === 0 ? "" : "display:none;"}">
        ${g.folders.map(([label, docs]) => `
          <div class="pick-group">
            <div class="pick-group-head">${esc(label)} <span class="pick-count">${docs.length}</span></div>
            <div class="pick-group-body">${docs
              .sort((a, b) => a.name.localeCompare(b.name, "ru")).map(rowHtml).join("")}</div>
          </div>`).join("")}
      </div>`).join("");

    new Dialog({
      title: "📚 Библиотека снаряжения",
      content: `<div class="wh-item-picker wh-gear-picker">
        <div class="pick-top"><input type="text" class="pick-search" placeholder="Поиск по названию…"/></div>
        <div class="gp-tabs">${tabs}</div>
        <div class="pick-list">${panes}</div>
      </div>`,
      buttons: { close: { label: "Закрыть" } },
      default: "close",
      render: html => {
        centerPicker(html);
        // Прилипание вкладок: высоты строки поиска и полосы вкладок кладём в
        // CSS-переменные — иначе заголовки папок наезжают на вкладки.
        const root = html.find(".wh-gear-picker")[0];
        if (root) requestAnimationFrame(() => {
          const topH = root.querySelector(".pick-top")?.offsetHeight ?? 0;
          const tabH = root.querySelector(".gp-tabs")?.offsetHeight  ?? 0;
          root.style.setProperty("--pick-top-h", `${topH}px`);
          root.style.setProperty("--gp-tabs-h", `${topH + tabH}px`);
        });
        html.find(".gp-tab").on("click", ev => {
          const idx = ev.currentTarget.dataset.tab;
          html.find(".gp-tab").removeClass("is-on");
          ev.currentTarget.classList.add("is-on");
          html.find(".gp-pane").each((_, p) => { p.style.display = p.dataset.pane === idx ? "" : "none"; });
        });
        html.find(".pick-add").on("click", async ev => {
          ev.preventDefault(); ev.stopPropagation();
          const doc = await fromUuid(ev.currentTarget.dataset.uuid);
          if (!doc) return;
          const obj = doc.toObject(); delete obj._id;
          await this.actor.createEmbeddedDocuments("Item", [obj]);
          ui.notifications.info(`Добавлено: ${doc.name}`);
          ev.currentTarget.closest(".pick-row")?.classList.add("just-added");
        });
        const toggle = (r) => {
          const d = r.querySelector(".pick-desc"), e = r.querySelector(".pick-exp");
          const open = d.style.display !== "none";
          d.style.display = open ? "none" : "block";
          e.textContent = open ? "▸" : "▾";
        };
        html.find(".pick-exp").on("click", ev => { ev.preventDefault(); toggle(ev.currentTarget.closest(".pick-row")); });
        html.find(".pick-name").on("click", ev => toggle(ev.currentTarget.closest(".pick-row")));
        html.find(".pick-search").on("input", ev => {
          const q = ev.currentTarget.value.toLowerCase().trim();
          // ВАЖНО: тело в фигурных скобках. classList.toggle возвращает булево, а
          // jQuery .each() прерывает обход, если колбэк вернул false — из-за этого
          // фильтр обрывался на первой же СОВПАВШЕЙ строке и остаток списка не
          // фильтровался вовсе.
          html.find(".pick-row").each((_, r) => {
            r.classList.toggle("pick-hidden", !!q && !(r.dataset.name || "").includes(q));
          });
          html.find(".pick-group").each((_, g) => {
            g.style.display = g.querySelectorAll(".pick-row:not(.pick-hidden)").length ? "" : "none";
          });
          // Совпадения могут лежать в другой вкладке, а она скрыта — поэтому
          // считаем найденное по каждой и подсказываем числом на кнопке.
          // Если в текущей вкладке пусто, а где-то есть — переключаемся туда сами.
          let firstHit = -1, total = 0;
          html.find(".gp-pane").each((_, pane) => {
            const n = pane.querySelectorAll(".pick-row:not(.pick-hidden)").length;
            total += n;
            if (n && firstHit < 0) firstHit = Number(pane.dataset.pane);
            const tab = html.find(`.gp-tab[data-tab="${pane.dataset.pane}"]`)[0];
            if (tab) {
              tab.dataset.hits = q ? String(n) : "";
              tab.classList.toggle("gp-tab-empty", !!q && !n);
            }
          });
          const active = html.find(".gp-tab.is-on")[0];
          const activeHits = active ? Number(active.dataset.hits || 0) : 0;
          if (q && !activeHits && firstHit >= 0) html.find(`.gp-tab[data-tab="${firstHit}"]`).trigger("click");
          html.find(".gp-empty").remove();
          if (q && !total) {
            html.find(".pick-list").append('<div class="gp-empty">Ничего не найдено</div>');
          }
        });
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-item-picker-dialog"], ...pickerPos(700, 680) }).render(true);
  }

  /** Выдаёт и сразу устанавливает базовые импланты Механикум. */
  async _grantMechanicusImplants() {
    const existing = this.actor.items.filter(i => i.type === "implant" || i.type === "cybernetic");
    const { MECHANICUS_IMPLANTS } = await import("../../constants/implants.mjs");
    const toAdd = [], toInstall = [];
    for (const data of MECHANICUS_IMPLANTS) {
      const found = existing.find(i => sameBilingualImplant(i.name, data.name));
      if (!found) {
        const d = foundry.utils.deepClone(data);
        d.flags = { ...(d.flags || {}), "warhammer-dbc": { ...(d.flags?.["warhammer-dbc"] || {}), installed: true } };
        toAdd.push(d);
      } else if (!found.getFlag("warhammer-dbc", "installed")) {
        toInstall.push({ _id: found.id, "flags.warhammer-dbc.installed": true });
      }
    }
    if (toAdd.length) await this.actor.createEmbeddedDocuments("Item", toAdd);
    if (toInstall.length) await this.actor.updateEmbeddedDocuments("Item", toInstall);
    return toAdd.length;
  }

  /** Выдаёт Скитарию установленные Боевые Латы (броня + дефлектор). */
  async _grantSkitariiWarPlate() {
    const { SKITARII_WAR_PLATE } = await import("../../constants/implants.mjs");
    const found = this.actor.items.find(i => (i.type === "implant" || i.type === "cybernetic") && sameBilingualImplant(i.name, SKITARII_WAR_PLATE.name));
    if (found) {
      if (!found.getFlag("warhammer-dbc", "installed")) {
        await found.update({ "flags.warhammer-dbc.installed": true });
      }
      return 0;
    }
    const d = foundry.utils.deepClone(SKITARII_WAR_PLATE);
    d.flags = { "warhammer-dbc": { installed: true } };
    await this.actor.createEmbeddedDocuments("Item", [d]);
    return 1;
  }

  // ── Страх / Безумие ────────────────────────────────────────────────────
}
