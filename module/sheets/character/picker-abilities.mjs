import { eliteTalentRank } from "../../constants/elite-mechanics.mjs";
import { subjugationRequirement } from "../../elite/beast-context.mjs";
// module/sheets/character/picker-abilities.mjs
// Пикер покупки Талантов, Черт и Мутаций: полный расчёт XP (синхронно с advance.mjs) + Кристальный Разум.

import {
  ALIGN_LABEL, CHAR_APTITUDES, charAptitudeSet, crystalMindInsanity,
  dynamicAptKind, hasCrystalMind, racialAffinityShift, resolveTalentAptitudes, specialTalentCostXP,
  talentAffinityCat, talentApts, talentCostXP, virtueCatForItem
} from "../../constants/advancement.mjs";
import { APTITUDES, CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { cultureCat } from "../../constants/legions.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../../constants/skills.mjs";
import { actorEliteList } from "../../helpers/elites.mjs";
import { esc } from "../../helpers/html.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { psyRatingTalentCost } from "../../helpers/toad-rules.mjs";
import { applyChatMode, chatMode } from "../../helpers/utils.mjs";
import { affilEntry } from "../../loyalists/throne.mjs";
import { talentReqRows } from "./elite-become.mjs";
import { Dialog, centerPicker, cultFxOf, pickerPos, talentGroupOf } from "./shared.mjs";

const normSearch = (s) => String(s || "").toLocaleLowerCase("ru").replace(/ё/g, "е");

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

/** Вычисляет общие параметры ценообразования таланта (идентично listeners/advance.mjs). */
export function computeTalentPricing(actor, doc, charApts) {
  const rank = eliteTalentRank(actor, doc);
  const tier = rank?.tier ?? doc.system?.tier;
  const rawApts = (doc.system?.aptitudes || []).filter(Boolean);
  const branch = talentGroupOf(doc.name) || (doc.folder?.name ?? doc.folder ?? "");
  const godOrVirtue = String(doc.system?.god || doc.system?.virtue || "").trim();
  const cultCat = cultureCat("talent", doc.name, branch, cultFxOf(actor))
    || (pickerAffilFriendly(actor, doc.name) ? "ally" : null)
    || virtueCatForItem(actor, godOrVirtue);
  const talOpts = {
    branch,
    name: doc.name,
    alwaysHostile: !!doc.system?.alwaysHostile,
    tier
  };
  const cat = talentAffinityCat(rawApts, charApts, cultCat, actor, godOrVirtue, talOpts);
  const toadXp = psyRatingTalentCost(actor, doc.name);
  const specXp = specialTalentCostXP(actor, doc.name, doc);
  const xp = (toadXp ?? specXp ?? talentCostXP(tier, rawApts, charApts, cultCat, actor, godOrVirtue, talOpts)) + (rank?.extraXp || 0);
  return { rawApts, branch, godOrVirtue, cultCat, talOpts, cat, toadXp, specXp, xp };
}

/** Начисление Безумия от Кристального Разума при покупке враждебного таланта. */
async function applyCrystalMindForTalent(actor, talentName, tier, cat) {
  if (cat !== "enemy" || !hasCrystalMind(actor)) return;
  const gain = crystalMindInsanity("talent", Number(tier) || 1);
  if (gain <= 0) return;
  const curIns = Number(actor.system?.insanity?.value) || 0;
  await actor.update({ "system.insanity.value": curIns + gain });
  const msg = `Кристальный Разум: +${gain} Безумия за враждебное продвижение (${talentName})`;
  globalThis.ui?.notifications?.info?.(msg);
  if (globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-path-card forbidden"><b>Кристальный Разум</b><div>Кристальный Разум: <b>+${gain} Безумия</b> за враждебное продвижение (${esc(talentName)}).</div></div>`
    }, chatMode()));
  }
}

export function dynamicTalentOptions(actor, doc, kind, charApts) {
  const defs = { skills: SKILLS_DEF, groupSkills: GROUP_SKILLS_DEF };
  const tier = doc.system?.tier || 3;
  const branch = talentGroupOf(doc.name) || (doc.folder?.name ?? doc.folder ?? "");
  const godOrVirtue = String(doc.system?.god || doc.system?.virtue || "").trim();
  const src = kind === "char"
    ? Object.entries(CHAR_APTITUDES).map(([k]) => [k, CHARACTERISTICS[k]?.label || k.toUpperCase()])
    : [...Object.entries(SKILLS_DEF).map(([k, v]) => [k, v.label]),
       ...Object.entries(GROUP_SKILLS_DEF).map(([k, v]) => [k, `${v.label} (группа)`])];
  return src.map(([key, label]) => {
    const apts = resolveTalentAptitudes(doc.name, doc.system?.aptitudes || [], key, defs);
    const cultCat = cultureCat("talent", doc.name, branch, cultFxOf(actor))
      || (pickerAffilFriendly(actor, doc.name) ? "ally" : null)
      || virtueCatForItem(actor, godOrVirtue);
    const talOpts = { branch, name: doc.name, alwaysHostile: !!doc.system?.alwaysHostile, tier };
    const cat = talentAffinityCat(apts, charApts, cultCat, actor, godOrVirtue, talOpts);
    const cost = talentCostXP(tier, apts, charApts, cultCat, actor, godOrVirtue, talOpts);
    return { key, label, apts, cat, cost };
  }).sort((a, b) => a.cost - b.cost || a.label.localeCompare(b.label, "ru"));
}

export function dynamicTalentCostRange(actor, doc, charApts, kind) {
  const opts = dynamicTalentOptions(actor, doc, kind, charApts);
  if (!opts.length) return "?";
  const lo = opts[0].cost, hi = opts[opts.length - 1].cost;
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

export function promptDynamicAptTalent(actor, doc, kind, charApts) {
  const opts = dynamicTalentOptions(actor, doc, kind, charApts);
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
             <span class="dyn-apts">склонности: ${o.apts.map(a => esc(APTITUDES[a] || a)).join(" + ")}</span>`);
        };
        html.find("#dyn-apt-sel").on("change", upd);
        upd();
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-dyn-apt-dialog"], width: 460 }).render(true);
  });
}

export function pickerTalentRequirements(doc, actor, opts) {
  const subjugation = subjugationRequirement(actor, doc);
  const rows = talentReqRows(subjugation ? {system:{specialization:doc.system.specialization}} : doc, actor, opts);
  if (subjugation) rows.push(subjugation);
  const branch = talentGroupOf(doc.name) || (doc.folder?.name ?? doc.folder ?? "");
  if (racialAffinityShift(actor, "talent", [branch, doc.name]).locked) {
    rows.push({ text: "Аэльдарии: ветка «Смелость» открывается после 2500 XP", ok: false });
  }
  return rows;
}

/** Общий путь для библиотеки и панели архетипа. Только ГМ может выдать дар без покупки. */
export async function addPickerItem(actor, d, kind, charApts, requirements = [], { grant, canCreate } = {}) {
  if (grant && (kind !== "talent" || !globalThis.game?.user?.isGM)) return;
  if (kind === "talent" && !grant) {
    const unmet = requirements.filter(r => r.ok === false);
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
  const rank = kind === "talent" && eliteTalentRank(actor, d);
  if (rank?.full) return ui.notifications.warn("Уже достигнут максимальный ранг таланта.");
  const obj = d.toObject ? d.toObject() : structuredClone(d);
  delete obj.folderParent;
  delete obj._id;
  delete obj.folder;
  delete obj.sort;
  let purchasedCat = null;
  if (kind === "talent") {
    obj.system = obj.system || {};
    if (rank) obj.system.tier = rank.tier;
    const dyn = dynamicAptKind(d.name);
    if (dyn) {
      const pick = await promptDynamicAptTalent(actor, d, dyn, charApts);
      if (!pick) return;
      obj.system.specialization = pick.label;
      obj.system.aptitudes      = pick.apts;
      obj.system.aptSource      = pick.key;
      obj.system.cost           = pick.cost;
      purchasedCat              = pick.cat;
      obj.flags = {
        ...(obj.flags || {}),
        "warhammer-dbc": {
          ...((obj.flags || {})["warhammer-dbc"] || {}),
          manualFields: dyn === "char" ? ["aptitudes", "effects"] : ["aptitudes"]
        }
      };
      if (dyn === "char") {
        obj.system.effects = { ...(obj.system.effects || {}), charBonusStat: pick.key };
      }
    } else {
      const pricing = computeTalentPricing(actor, d, charApts);
      obj.system.cost = pricing.xp;
      purchasedCat = pricing.cat;
    }
    obj.system.purchased = !grant;
    obj.system.granted = !!grant;
    if (grant) {
      obj.system.cost = 0;
      obj.flags ??= {};
      (obj.flags["warhammer-dbc"] ??= {}).eliteGrant = grant;
    }
  }
  if (grant && !globalThis.game?.user?.isGM) return;
  if (canCreate && !canCreate()) return;
  if (rank && rank.owned !== eliteTalentRank(actor, d)?.owned) return;
  const [created] = await actor.createEmbeddedDocuments("Item", [obj]);
  if (!created) return;
  if (!grant && kind === "talent" && purchasedCat === "enemy") {
    await applyCrystalMindForTalent(actor, d.name, obj.system?.tier || 1, purchasedCat);
  }
  ui.notifications.info(kind === "talent" && obj.system?.cost
    ? `Куплено: ${d.name} (−${obj.system.cost} XP)` : `Добавлено: ${d.name}`);
  return created;
}

const HARD_LOCK_REQ_RE = /^(?:элитный\s+архетип|раса|субраса|аэльдари|покровительство|добродетель|женщина|псайкер|psyker|без\s+покровительства|нет\s+трейта|потрачено\s+\d)/i;
const CHAR_REQ_RE = /^(?:WS|BS|S|T|A|А|I|І|P|Р|W|F|Inf|Cor)\s?(\d+)\+?$/i;
const PR_REQ_RE = /^(?:б|э)?PR\s*(\d+)\+?$/i;

/**
 * Классифицирует доступность таланта для быстрого фильтра по умолчанию:
 *  • "ready"  — все проверяемые требования выполнены;
 *  • "almost" — до выполнения 1–2 шага (характеристика в пределах 10, 1 ранг навыка,
 *               +1 PR для действующего псайкера или 1 недостающий пререквизит-талант; без жёстких замков расы/элитки/бога);
 *  • "locked" — далеко по требованиям или закрыт жёстким замком.
 */
export function classifyTalentAvailability(reqRows = []) {
  const failed = (reqRows || []).filter(r => r && r.ok === false);
  if (!failed.length) return "ready";
  if (failed.length > 2) return "locked";

  let closeChars = 0;
  for (const r of failed) {
    const txt = String(r.text || "").trim();
    const have = String(r.have || "").trim();
    if (r.isElite || HARD_LOCK_REQ_RE.test(txt)) return "locked";

    const cm = txt.match(CHAR_REQ_RE);
    if (cm) {
      const need = Number(cm[1]);
      const cur = Number(have);
      if (Number.isFinite(cur) && need - cur <= 10) {
        closeChars++;
        continue;
      }
      return "locked";
    }

    const prm = txt.match(PR_REQ_RE);
    if (prm) {
      const need = Number(prm[1]);
      const hm = have.match(/(\d+)/);
      const cur = hm ? Number(hm[1]) : 0;
      if (cur > 0 && need - cur <= 1) continue;
      return "locked";
    }

    // Навык с требуемым рангом (+0 / +10 / +20 / +30 / +40): «почти» = не больше 1 шага (10) до порога
    const skPlus = txt.match(/\+(\d+)\s*$/);
    if (skPlus) {
      const needB = Number(skPlus[1]);
      const hb = have.match(/\+(\d+)/);
      const curB = hb ? Number(hb[1]) : -10;
      if (needB - curB <= 10) continue;
      return "locked";
    }
  }
  if (failed.length === 1) return "almost";
  return closeChars === 2 ? "almost" : "locked";
}

export async function openItemPicker(sheet, kind) {
  await ensureStyle("libraries");
  const actor = sheet.actor;
  const PACKS = { trait: "warhammer-dbc.traits", mutation: "warhammer-dbc.mutations", talent: "warhammer-dbc.talents" };
  const packName = PACKS[kind] || PACKS.talent;
  const pack = game.packs.get(packName);
  if (!pack) return ui.notifications.warn(`Компендиум не найден: ${packName}`);
  const docs = await packDocs(pack.collection);

  const groups = new Map();
  for (const d of docs) {
    const f = d.folder;
    const parent = f?.folder?.name || "";
    const label = f ? (parent ? `${parent} · ${f.name}` : f.name) : "Прочее";
    const sort = (f?.folder?.sort ?? 900000) * 1000 + (f?.sort ?? 0);
    if (!groups.has(label)) groups.set(label, { sort, items: [], parent: parent || (f?.name ?? "Прочее") });
    groups.get(label).items.push(d);
  }
  const ordered = [...groups.entries()].sort((a, b) => a[1].sort - b[1].sort || a[0].localeCompare(b[0], "ru"));
  const kindLabel = kind === "trait" ? "черты" : (kind === "mutation" ? "мутации" : "таланта");
  const charApts = charAptitudeSet(actor.system.aptitudes);
  const actorElites = actorEliteList(actor);
  const actorElitesLow = actorElites.map(n => n.toLowerCase());
  const ownedItemNames = new Set((actor.items || [])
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
  const entryById = new Map();

  let readyCount = 0;
  let reachableCount = 0;
  let myEliteCount = 0;
  let unownedCount = 0;
  let totalCount = 0;

  // Фаза 1 (быстрая, без генерации HTML и без тяжёлого расчёта цен): индексируем записи и считаем доступность
  const groupEntries = ordered.map(([label, g]) => {
    const sortedDocs = g.items
      .slice()
      .sort((a, b) => ((a.system.tier || 0) - (b.system.tier || 0)) || a.name.localeCompare(b.name, "ru"));
    const entries = sortedDocs.map(d => {
      const enKey = String(d.name || "").split("/")[0].trim().toLowerCase();
      const isOwned = kind === "talent" && ownedItemNames.has(enKey);
      const reqRows = kind === "talent" ? pickerTalentRequirements(d, actor, reqOpts) : [];
      if (kind === "talent") reqCache.set(d.id, reqRows);
      const failedReqs = reqRows.filter(r => r.ok === false);
      const availTier = kind === "talent" ? classifyTalentAvailability(reqRows) : "ready";
      const reqOk = availTier === "ready";
      const isAlmost = availTier === "almost";
      const isMyElite = kind === "talent" && /^Элитный\s+архетип\s*:/i.test(String(d.system.specialization || "")) && reqRows.some(r => r.isElite && r.ok === true);

      totalCount++;
      if (reqOk) readyCount++;
      if (reqOk || isAlmost) reachableCount++;
      if (isMyElite) myEliteCount++;
      if (!isOwned) unownedCount++;

      const aptHay = kind === "talent"
        ? ((d.system.aptitudes || []).length
          ? (d.system.aptitudes || []).flatMap(a => [a, APTITUDES[a] || ""])
          : ["general", "общая"])
        : [];
      const hay = normSearch([
        d.name, label, d.system.requirement, d.system.god, d.system.virtue, d.system.specialization,
        d.system.tier ? `ур.${d.system.tier} ур${d.system.tier} ${d.system.tier} уровень` : "",
        ...aptHay
      ].filter(Boolean).join(" "));

      const entry = {
        id: d.id,
        doc: d,
        label,
        parent: g.parent,
        isOwned,
        reqRows,
        failedReqs,
        availTier,
        reqOk,
        isAlmost,
        isMyElite,
        hay,
        nameNorm: normSearch(d.name),
        _rowHtml: null,
        _descHtml: null
      };
      entryById.set(d.id, entry);
      return entry;
    });
    return { label, parent: g.parent, entries };
  });

  // Ленивый рендер строки (вычисляется только для реально отображаемых строк и кэшируется)
  const buildEntryMeta = (entry) => {
    if (entry._meta) return entry._meta;
    const d = entry.doc;
    let cost = "";
    let metaBadges = "";
    let reqSubHtml = "";
    let descReqHtml = "";
    if (kind === "talent") {
      const pricing = computeTalentPricing(actor, d, charApts);
      const aptLabels = pricing.rawApts.map(a => APTITUDES[a] || a);
      const godLabel = pricing.godOrVirtue;
      const dyn = dynamicAptKind(d.name);
      if (dyn) {
        const range = dynamicTalentCostRange(actor, d, charApts, dyn);
        cost = `<span class="pick-cost cost-dyn" data-tooltip="Склонности «как у ${dyn === "char" ? "Характеристики" : "Навыка"}» — цена зависит от выбора при покупке (стр. 62)">${range} XP</span>`;
      } else {
        const { cat, toadXp, specXp, xp, rawApts } = pricing;
        cost = toadXp != null
          ? `<span class="pick-cost cost-${cat}" data-tooltip="«Жабья Книга Псайкеров»: 200 xp × PR, на который продвигается псайкер">${xp} XP</span>`
          : specXp != null
            ? `<span class="pick-cost cost-${cat}" data-tooltip="Особая цена таланта по правилам">${xp} XP</span>`
            : `<span class="pick-cost cost-${cat}" data-tooltip="${ALIGN_LABEL[cat]} — совпадений склонностей: ${talentApts(rawApts).filter(a => charApts.has(a)).length}${rawApts.length ? "" : " (склонностей нет — считается «Общая»)"}">${xp} XP</span>`;
      }
      const mParts = [];
      if (godLabel) mParts.push(`<span class="pick-tag pick-tag-god">${esc(godLabel)}</span>`);
      if (aptLabels.length) mParts.push(`<span class="pick-tag pick-tag-apt">${esc(aptLabels.join(", "))}</span>`);
      else mParts.push(`<span class="pick-tag pick-tag-apt">Общая</span>`);
      metaBadges = mParts.join("");

      if (entry.reqRows.length) {
        const chips = entry.reqRows.map(r => {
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
    entry._meta = { cost, metaBadges, reqSubHtml, descReqHtml };
    return entry._meta;
  };

  const renderRowHtml = (entry) => {
    if (entry._rowHtml) return entry._rowHtml;
    const d = entry.doc;
    const { cost, metaBadges, reqSubHtml } = buildEntryMeta(entry);
    const tier = (kind === "talent" && d.system.tier) ? `<span class="pick-tier">Ур.${d.system.tier}</span>` : "";
    const rowCls = [
      "pick-row",
      entry.isOwned ? "pick-row-owned" : "",
      entry.isAlmost ? "pick-row-almost" : "",
      (kind === "talent" && !entry.reqOk) ? "pick-row-locked" : ""
    ].filter(Boolean).join(" ");
    const addTip = kind === "talent" && !entry.reqOk
      ? `Не выполнены требования: ${entry.failedReqs.map(r => r.text).join(", ")} (клик — подтвердить покупку по решению ГМа)`
      : "Купить и добавить на лист";
    const statusBadge = entry.isOwned
      ? `<span class="pick-owned">✓ Изучен</span>`
      : (entry.isAlmost ? `<span class="pick-almost" data-tooltip="Почти доступен: осталось 1–2 шага до требований">~ Почти</span>` : "");
    entry._rowHtml = `<div class="${rowCls}" data-id="${entry.id}" data-name="${esc(entry.nameNorm)}" data-req-ok="${entry.reqOk ? "1" : "0"}" data-almost="${entry.isAlmost ? "1" : "0"}" data-owned="${entry.isOwned ? "1" : "0"}" data-my-elite="${entry.isMyElite ? "1" : "0"}">
      <div class="pick-head">
        <button type="button" class="pick-exp" data-tooltip="Показать описание">▸</button>
        <span class="pick-name" data-tooltip="Раскрыть">${esc(d.name)}</span>${statusBadge}${entry.reqRows.length ? metaBadges : ""}${tier}${cost}
        <button type="button" class="pick-add${kind === "talent" && !entry.reqOk ? " is-locked" : ""}" data-id="${entry.id}" data-tooltip="${esc(addTip)}">＋</button>
      </div>
      ${reqSubHtml}
      <div class="pick-desc" style="display:none;"></div>
    </div>`;
    return entry._rowHtml;
  };

  const renderDescHtml = (entry) => {
    if (entry._descHtml == null) {
      const d = entry.doc;
      const { descReqHtml } = buildEntryMeta(entry);
      const ben = esc(d.system.benefit || d.system.description || "—").replace(/\n/g, "<br>");
      entry._descHtml = `${descReqHtml}<div class="pick-desc-body">${ben}</div>`;
    }
    return entry._descHtml;
  };

  const PAGE_SIZE = 80;
  let currentMatchedGroups = [];
  let renderedGroupIdx = 0;

  const collectFilteredGroups = (qRaw, gFilter, availFilter) => {
    const q = normSearch(qRaw).trim();
    const words = q.split(/\s+/).filter(Boolean);
    let totalShown = 0;
    const out = [];
    for (const grp of groupEntries) {
      const inGrp = !gFilter || (gFilter.startsWith("p:") ? grp.parent === gFilter.slice(2) : grp.label === gFilter.slice(2));
      if (!inGrp) continue;
      const matched = [];
      for (const e of grp.entries) {
        const availOk = !availFilter
          || (availFilter === "reachable" && (e.reqOk || e.isAlmost))
          || (availFilter === "ready" && e.reqOk)
          || (availFilter === "my-elite" && e.isMyElite)
          || (availFilter === "unowned" && !e.isOwned);
        if (!availOk) continue;
        if (words.length && !words.every(w => e.hay.includes(w))) continue;
        matched.push(e);
      }
      if (!matched.length) continue;
      totalShown += matched.length;
      out.push({ label: grp.label, parent: grp.parent, matched });
    }
    return { groups: out, totalShown };
  };

  const renderNextBatchHtml = () => {
    let rowsAdded = 0;
    const chunks = [];
    while (renderedGroupIdx < currentMatchedGroups.length && (rowsAdded < PAGE_SIZE || chunks.length === 0)) {
      const g = currentMatchedGroups[renderedGroupIdx++];
      rowsAdded += g.matched.length;
      chunks.push(`<div class="pick-group" data-group="${esc(g.label)}" data-parent="${esc(g.parent)}"><div class="pick-group-head" data-tooltip="Свернуть / развернуть"><span class="pick-caret">▾</span>${esc(g.label)} <span class="pick-count">${g.matched.length}</span></div><div class="pick-group-body">${g.matched.map(renderRowHtml).join("")}</div></div>`);
    }
    let remRows = 0;
    for (let i = renderedGroupIdx; i < currentMatchedGroups.length; i++) remRows += currentMatchedGroups[i].matched.length;
    return { html: chunks.join(""), remRows };
  };

  const parents = new Map();
  for (const [label, g] of ordered) { if (!parents.has(g.parent)) parents.set(g.parent, []); parents.get(g.parent).push(label); }
  const grpOptions = [`<option value="">Все группы</option>`, ...[...parents].map(([par, labels]) =>
    labels.length === 1 && labels[0] === par ? `<option value="g:${esc(par)}">${esc(par)}</option>`
      : `<optgroup label="${esc(par)}"><option value="p:${esc(par)}">${esc(par)} — все</option>${labels.map(l => `<option value="g:${esc(l)}">${esc(l.replace(par + " · ", ""))}</option>`).join("")}</optgroup>`)].join("");
  const defaultAvail = kind === "talent" ? "reachable" : "";
  const availSelect = kind === "talent"
    ? `<select class="pick-avail" data-tooltip="По умолчанию открываются доступные и почти доступные таланты для мгновенной загрузки">
        <option value="reachable" selected>Доступные и почти (${reachableCount})</option>
        <option value="ready">Только доступные (${readyCount})</option>
        ${actorElites.length ? `<option value="my-elite">Мои элитки (${myEliteCount})</option>` : ""}
        <option value="unowned">Ещё не изученные (${unownedCount})</option>
        <option value="">Все таланты (${totalCount})</option>
      </select>`
    : "";

  const initRes = collectFilteredGroups("", "", defaultAvail);
  currentMatchedGroups = initRes.groups;
  renderedGroupIdx = 0;
  const initBatch = renderNextBatchHtml();
  const content = `<div class="wh-item-picker">
    <div class="pick-top">
      <input type="search" class="pick-search" placeholder="Поиск ${kindLabel}: название, требования, группа, склонность…" autocomplete="off"/>
      <select class="pick-grp" data-tooltip="Показать только группу">${grpOptions}</select>
      ${availSelect}
      <button type="button" class="pick-custom" data-tooltip="Создать свой ${kindLabel} с нуля">＋ Своё</button>
    </div>
    <div class="pick-list"><div class="pick-list-inner">${initBatch.html}</div><button type="button" class="pick-load-more" ${initBatch.remRows ? "" : "hidden"}>Показать ещё (${initBatch.remRows})…</button><div class="pick-empty-search" ${initRes.totalShown ? "hidden" : ""}>Ничего не найдено — измените запрос или переключите фильтр (напр. «Все таланты»).</div></div>
  </div>`;

  new Dialog({
    title: kind === "trait" ? "Добавить черту" : (kind === "mutation" ? "Добавить мутацию / Дар" : "Покупка таланта — требования и цена XP"),
    content,
    buttons: { close: { label: "Закрыть" } },
    default: "close",
    render: html => {
      centerPicker(html);
      const rootEl = html[0];
      const listWrap = rootEl?.querySelector?.(".pick-list");
      const listInner = rootEl?.querySelector?.(".pick-list-inner");
      const moreBtn = rootEl?.querySelector?.(".pick-load-more");
      const emptyEl = rootEl?.querySelector?.(".pick-empty-search");

      const appendMore = () => {
        if (!listInner || renderedGroupIdx >= currentMatchedGroups.length) return;
        const { html: nextChunk, remRows } = renderNextBatchHtml();
        if (nextChunk) listInner.insertAdjacentHTML("beforeend", nextChunk);
        if (moreBtn) {
          moreBtn.hidden = remRows <= 0;
          moreBtn.textContent = `Показать ещё (${remRows})…`;
        }
      };

      moreBtn?.addEventListener("click", appendMore);
      listWrap?.addEventListener("scroll", () => {
        if (renderedGroupIdx >= currentMatchedGroups.length) return;
        if (listWrap.scrollTop + listWrap.clientHeight >= listWrap.scrollHeight - 240) appendMore();
      }, { passive: true });

      html.find(".pick-custom").on("click", async ev => {
        ev.preventDefault();
        const item = await Item.create({ name: kind === "trait" ? "Новая черта" : (kind === "mutation" ? "Новая мутация" : "Новый талант"), type: kind }, { parent: actor });
        item?.sheet?.render(true);
      });

      const toggleRow = (row) => {
        if (!row) return;
        const desc = row.querySelector(".pick-desc");
        const exp = row.querySelector(".pick-exp");
        if (!desc) return;
        const open = desc.style.display !== "none";
        if (!open && !desc.dataset.filled) {
          const entry = entryById.get(row.dataset.id);
          if (entry) desc.innerHTML = renderDescHtml(entry);
          desc.dataset.filled = "1";
        }
        desc.style.display = open ? "none" : "block";
        if (exp) exp.textContent = open ? "▸" : "▾";
      };

      // Единый делегированный обработчик вместо сотен подписок на каждую строку
      listInner?.addEventListener("click", async (ev) => {
        const addBtn = ev.target.closest(".pick-add");
        if (addBtn) {
          ev.preventDefault();
          ev.stopPropagation();
          const row = addBtn.closest(".pick-row");
          const entry = entryById.get(addBtn.dataset.id);
          if (!entry) return;
          const added = await addPickerItem(actor, entry.doc, kind, charApts, reqCache.get(entry.id));
          if (!added) return;
          row?.classList.add("just-added");
          return;
        }
        const grpHead = ev.target.closest(".pick-group-head");
        if (grpHead) {
          const gr = grpHead.closest(".pick-group");
          gr.classList.toggle("pick-collapsed");
          const c = gr.querySelector(".pick-caret");
          if (c) c.textContent = gr.classList.contains("pick-collapsed") ? "▸" : "▾";
          return;
        }
        const expHit = ev.target.closest(".pick-exp, .pick-name");
        if (expHit) {
          ev.preventDefault();
          toggleRow(expHit.closest(".pick-row"));
        }
      });

      let searchTimer = 0;
      const applyFilter = () => {
        if (!listInner) return;
        const q = String(html.find(".pick-search").val() || "");
        const g = String(html.find(".pick-grp").val() || "");
        const avail = String(html.find(".pick-avail").val() ?? defaultAvail);
        const res = collectFilteredGroups(q, g, avail);
        currentMatchedGroups = res.groups;
        renderedGroupIdx = 0;
        const batch = renderNextBatchHtml();
        listInner.innerHTML = batch.html;
        if (listWrap) listWrap.scrollTop = 0;
        if (moreBtn) {
          moreBtn.hidden = batch.remRows <= 0;
          moreBtn.textContent = `Показать ещё (${batch.remRows})…`;
        }
        if (emptyEl) emptyEl.hidden = res.totalShown > 0;
      };
      html.find(".pick-search").on("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(applyFilter, 75);
      });
      html.find(".pick-grp").on("change", applyFilter);
      html.find(".pick-avail").on("change", applyFilter);
    }
  }, { classes: ["dialog", "warhammer-dbc", "wh-cog", "wh-holo", "wh-item-picker-dialog"], ...pickerPos(720, 680) }).render(true);
}
