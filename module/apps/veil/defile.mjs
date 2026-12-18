// module/apps/veil/defile.mjs
// Вкладка «Осквернение» (крафт Демонического оружия): кэш async fromUuid, расчёт порога,
// лимит Связывания по степеням успеха и защита flags["warhammer-dbc"].lockSync = true.

import { evalTest } from "../../helpers/test.mjs";
import { buildRitualSkills } from "../../constants/rituals.mjs";
import {
  DW_GODS, DW_GODS_MAP, DEMON_INF_FORMULAS, VESSEL_RESONANCE, VESSEL_RESONANCE_GROUPS,
  DEMON_WEAPON_COMMON, rollDemonProperty, propsFromRow
} from "../../constants/demon-weapon.mjs";
import { chatMode, applyChatMode, clamp } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { ITEM_QUALITY, normQuality } from "../../constants/quality.mjs";
import { _addFlatDamage, ritualActorsList } from "./state.mjs";

function ensureCache(app) {
  if (!app._defileWeaponCache) app._defileWeaponCache = new Map();
  if (!app._defileWeaponLoading) app._defileWeaponLoading = new Set();
}

export function clearDefileCache(app) {
  app?._defileWeaponCache?.clear?.();
  app?._defileWeaponLoading?.clear?.();
}

export function getDefileWeaponSync(app) {
  const uuid = app.defile.weaponUuid;
  if (!uuid) return null;
  ensureCache(app);
  // Мировые документы всегда читаем свежими через fromUuidSync; кэшируем только компендиумные.
  try {
    const doc = fromUuidSync(uuid);
    if (doc && typeof doc === "object" && doc.system) {
      if (doc.pack) app._defileWeaponCache.set(uuid, doc);
      return doc;
    }
  } catch (err) {
    console.warn("warhammer-dbc | defile fromUuidSync:", err);
  }
  if (app._defileWeaponCache.has(uuid)) {
    return app._defileWeaponCache.get(uuid);
  }

  if (!app._defileWeaponLoading.has(uuid) && typeof fromUuid === "function") {
    app._defileWeaponLoading.add(uuid);
    Promise.resolve(fromUuid(uuid)).then(resolved => {
      app._defileWeaponLoading.delete(uuid);
      if (resolved && resolved.system) {
        if (resolved.pack) app._defileWeaponCache.set(uuid, resolved);
        if (app.defile.weaponUuid === uuid && app.rendered) app.render(false);
      }
    }).catch(err => {
      app._defileWeaponLoading.delete(uuid);
      console.warn("warhammer-dbc | defile fromUuid:", err);
    });
  }
  return null;
}

export async function resolveDefileWeaponAsync(app) {
  const uuid = app.defile.weaponUuid;
  if (!uuid) return null;
  ensureCache(app);
  try {
    const syncDoc = fromUuidSync(uuid);
    if (syncDoc && syncDoc.system) {
      if (syncDoc.pack) app._defileWeaponCache.set(uuid, syncDoc);
      return syncDoc;
    }
  } catch (err) {
    console.warn("warhammer-dbc | defile resolveDefileWeaponAsync sync:", err);
  }
  const cached = app._defileWeaponCache.get(uuid);
  if (cached && cached.system) return cached;
  try {
    const doc = await fromUuid(uuid);
    if (doc && doc.system) {
      if (doc.pack) app._defileWeaponCache.set(uuid, doc);
      return doc;
    }
  } catch (err) {
    console.warn("warhammer-dbc | defile resolveDefileWeaponAsync:", err);
  }
  return null;
}

export function buildDefileData(app) {
  const D = app.defile;
  const item = app._defileWeapon();
  const wSys = item?.system || null;
  const godMeta = DW_GODS_MAP[D.god] || DW_GODS_MAP.undivided;

  // Резонанс сосуда: авто-детект из оружия + ручные чекбоксы.
  const auto = {};
  if (wSys) {
    if (wSys.legacyWeapon) auto.legacyFriend = true;
    if (wSys.sacred)       auto.sacredDefile = true;
    if (wSys.quality === "best")   auto.qbest = true;
    if (wSys.quality === "common") auto.qcommon = true;
    if (wSys.quality === "poor")   auto.qpoor = true;
    if (wSys.weaponClass === "melee") auto.melee = true;
    const props = new Set((wSys.weaponProps || []).map(p => p.key));
    if (props.has("primitive")) auto.primitive = true;
    if (props.has("powerField") || /plasma|melta|плазм|мельт/i.test(wSys.weaponType || "")) auto.hitech = true;
  }
  const resGroups = VESSEL_RESONANCE_GROUPS.map(grp => ({
    group: grp,
    mods: VESSEL_RESONANCE.filter(m => m.group === grp).map(m => ({
      key: m.key, label: m.label, value: m.value, signed: (m.value > 0 ? "+" : "") + m.value,
      pos: m.value > 0, active: !!(D.resonance[m.key] ?? auto[m.key])
    }))
  }));
  let resonanceTotal = 0;
  for (const m of VESSEL_RESONANCE) {
    const on = (D.resonance[m.key] ?? auto[m.key]);
    if (on) resonanceTotal += m.value;
  }
  resonanceTotal += Number(D.ironwork || 0);

  // Ритуалист со сцены + его Навык (динамические знания: FL Демоны/Варп/Ересь).
  const actors = ritualActorsList();
  if (!actors.find(a => a.id === D.ritualistId)) D.ritualistId = actors[0]?.id || "";
  const actor = game.actors.get(D.ritualistId) || null;
  const available = actor ? buildRitualSkills(actor) : [];
  if (!available.find(o => o.value === D.skillValue)) {
    const pref = available.find(o => /демон|варп|ерес|forbidden|daemon|warp|heres/i.test(o.label));
    D.skillValue = pref?.value || available[0]?.value || "";
  }
  const skillOpt = available.find(o => o.value === D.skillValue) || null;
  const skillTotal = skillOpt ? skillOpt.total : -20;
  const lore = /ерес|heres/i.test(skillOpt?.label || "") ? "heresy"
             : /варп|warp/i.test(skillOpt?.label || "") ? "warp" : "daemons";
  const baseDiff = lore === "daemons" ? -50 : -60;

  const sgn = (n) => (n >= 0 ? "+" : "") + n;
  const infHalf = -Math.ceil((Number(D.demonInf) || 0) / 2);
  const rows = [
    { label: skillOpt ? `Навык: ${skillOpt.label}` : "— выберите навык —", val: skillTotal, primary: true },
    { label: `Базовая сложность (${lore === "daemons" ? "Демоны" : lore === "heresy" ? "Ересь" : "Варп"})`, val: baseDiff },
    ...(D.trueNameKnown ? [{ label: "Известно Истинное Имя", val: 20 }] : []),
    ...(D.demonWilling ? [{ label: "Демон желает заключения", val: 10 }] : []),
    { label: "½ Inf демона", val: infHalf },
    { label: "Резонанс сосуда", val: resonanceTotal },
    ...(D.sacrificedAssist ? [{ label: `Жертвы-ассистенты ×${D.sacrificedAssist}`, val: D.sacrificedAssist * 10 }] : []),
    ...(D.gmMod ? [{ label: "ГМ-модификатор", val: Number(D.gmMod) }] : [])
  ].map(r => ({ ...r, signed: sgn(r.val) }));
  const threshold = rows.reduce((s, r) => s + r.val, 0);

  const propCount = Math.max(1, (Number(D.demonWb) || 1) - (Number(D.binding) || 0));

  return {
    hasWeapon: !!item,
    weaponName: item?.name || "",
    weaponImg: item?.img || "",
    weaponLine: wSys ? `${wSys.damage || "—"} · Pen ${wSys.penetration || 0} · ${ITEM_QUALITY[normQuality(wSys.quality)]?.abbr || "Comm.Q"}` : "",
    alreadyDaemon: !!wSys?.daemonWeapon?.bound,
    gods: DW_GODS.map(g => ({ key: g.key, label: g.label, color: g.color, selected: g.key === D.god })),
    godMeta,
    formulas: DEMON_INF_FORMULAS.map(f => ({ ...f, selected: f.key === D.demonFormula })),
    demonName: D.demonName, demonWb: D.demonWb, demonInf: D.demonInf, binding: D.binding,
    ironwork: D.ironwork, gmMod: D.gmMod,
    actors: actors.map(a => ({ id: a.id, name: a.name, selected: a.id === D.ritualistId })),
    hasActor: !!actor, noActors: actors.length === 0,
    skills: available.map(o => ({ value: o.value, label: o.label, selected: o.value === D.skillValue })),
    skillTotal, skillTotalSigned: sgn(skillTotal),
    trueNameKnown: D.trueNameKnown, demonWilling: D.demonWilling, sacrificedAssist: D.sacrificedAssist,
    resGroups, resonanceTotal, resonanceSigned: sgn(resonanceTotal),
    rows, threshold, thresholdSigned: sgn(threshold),
    propCount, common: DEMON_WEAPON_COMMON
  };
}

export async function runDefileRitual(app) {
  const D = app.defile;
  const item = await resolveDefileWeaponAsync(app);
  if (!item) { ui.notifications?.warn("Осквернение: перетащите оружие-сосуд."); return; }
  if (item.system?.daemonWeapon?.bound) { ui.notifications?.warn("Это оружие уже демоническое."); return; }
  const data = app._defileData();
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const t = evalTest(rv, data.threshold);
  const success = t.success;
  const dos = success ? t.deg : 0;
  const godMeta = data.godMeta;

  let body = `<div class="wh-warp-card wv-defile-card" style="--gc:${godMeta.color}">
    <div class="roll-header">⚒ Ритуал Создания Демонического Оружия — ${esc(item.name)}</div>
    <div class="roll-outcome"><b>${rv}</b> vs Порог <b>${data.thresholdSigned}</b> → ${success
      ? `<span class="roll-success">Успех (${dos} ст.)</span>` : `<span class="roll-fail">Провал</span>`}</div>`;
  if (success) {
    const hasBind = D.binding !== "" && D.binding != null && Number.isFinite(Number(D.binding));
    const bindVal = hasBind ? Math.max(0, Number(D.binding)) : dos;
    body += `<div class="dc-line">Демон вселён в оружие. Связывание установлено до <b>${Math.min(dos, bindVal)}</b> (≤ успехов).</div>
      <div class="dc-line">Нажмите «Осквернить» на панели, чтобы применить свойства к оружию.</div>`;
  } else {
    body += `<div class="dc-line">Демон вырывается: Сосуд уничтожен, +5 ко всем Хар-кам демона и +2 Раны за каждый Провал Часов. Отвращение Варпа. Участники с Cor&lt;75 получают +1d5+1 Порчи.</div>`;
  }
  body += `<div class="dc-foot">Цена: Ритуалист и ассистенты — 2d10 урона во все Характеристики; Феномен.</div></div>`;
  await ChatMessage.create(applyChatMode({ content: body, speaker: { alias: "Кузница Душ" }, rolls: [roll], sound: CONFIG.sounds?.dice }, chatMode()));
  app._defileLastSuccess = success ? { dos, weaponUuid: D.weaponUuid } : null;
  app.render(false);
}

export async function runDefileApply(app) {
  const D = app.defile;
  const item = await resolveDefileWeaponAsync(app);
  if (!item) { ui.notifications?.warn("Осквернение: перетащите оружие-сосуд."); return; }
  if (!game.user?.isGM && !item.isOwner) {
    ui.notifications?.warn("Осквернение: у вас нет прав изменять это оружие.");
    return;
  }
  if (item.pack && game.packs?.get(item.pack)?.locked) {
    ui.notifications?.warn("Осквернение: предмет находится в заблокированном компендиуме.");
    return;
  }
  if (item.system?.daemonWeapon?.bound) { ui.notifications?.warn("Это оружие уже демоническое."); return; }

  const wb = Math.max(1, Number(D.demonWb) || 1);
  let binding = Math.max(0, Number(D.binding) || 0);
  // Enforce binding cap from the ritual's degrees of success (_defileLastSuccess.dos).
  if (
    app._defileLastSuccess
    && (!app._defileLastSuccess.weaponUuid || app._defileLastSuccess.weaponUuid === D.weaponUuid)
    && Number.isFinite(Number(app._defileLastSuccess.dos))
  ) {
    const cap = Math.max(0, Number(app._defileLastSuccess.dos));
    if (binding > cap) {
      binding = cap;
      D.binding = cap;
      ui.notifications?.info(`Осквернение: Связывание ограничено успехами ритуала (${cap}).`);
    }
  }
  const count = Math.max(1, wb - binding);
  const godMeta = DW_GODS_MAP[D.god] || DW_GODS_MAP.undivided;

  // Генерация N свойств: минимум одно по таблице бога (если не Неделимый), остальные — Неделимый/бог.
  const generated = [];
  const usedNames = new Set();
  for (let n = 0; n < count; n++) {
    const useGod = (D.god !== "undivided") && (n === 0 || Math.random() < 0.5) ? D.god : "undivided";
    let r, guard = 0;
    do { r = rollDemonProperty(useGod); guard++; } while (usedNames.has(r.name) && guard < 12);
    usedNames.add(r.name);
    generated.push(r);
  }

  // Снимок исходного состояния — для корректного возврата при освобождении демона.
  const preProps  = foundry.utils.deepClone(item.system.weaponProps || []);
  const preDamage = item.system.damage || "";
  const prePen    = Number(item.system.penetration) || 0;

  let props = foundry.utils.deepClone(preProps);
  const addProp = (p) => {
    if (!p?.key) return;
    const ex = props.find(x => x.key === p.key);
    if (ex) {
      if (p.rating != null) ex.rating = Math.max(ex.rating || 0, p.rating);
    } else {
      props.push(p);
    }
  };
  props = props.filter(p => p.key !== "primitive" && p.key !== "sanctified");
  addProp({ key: "reinforced" });
  for (const g of generated) for (const p of propsFromRow(g.prop, wb)) addProp(p);

  const newDamage = _addFlatDamage(preDamage, wb);
  const newPen    = prePen + wb;
  const propertiesStore = generated.map(g => ({
    god: g.god,
    godLabel: (DW_GODS_MAP[g.god]?.label || "Неделимый"),
    name: g.name,
    text: g.text,
    roll: g.total
  }));

  await item.update({
    "flags.warhammer-dbc.lockSync": true,
    "system.weaponProps": props,
    "system.damage": newDamage,
    "system.penetration": newPen,
    "system.daemonWeapon": {
      bound: true, god: D.god, demonName: D.demonName || "",
      binding, demonWb: wb, demonInf: Number(D.demonInf) || 0,
      subdued: !!D.demonWilling, runic: false, properties: propertiesStore,
      preProps, preDamage, prePen, hasSnapshot: true
    }
  });

  const propHtml = generated.map(g => `<div class="dc-prop"><span class="dc-prop-god" style="color:${(DW_GODS_MAP[g.god]?.color) || "#b477ff"}">${(DW_GODS_MAP[g.god]?.label) || "Неделимый"}</span> <b>${esc(g.name)}</b> — ${esc(g.text)}</div>`).join("");
  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Кузница Душ" },
    content: `<div class="wh-warp-card wv-defile-card" style="--gc:${godMeta.color}">
      <div class="roll-header">⛧ ${esc(item.name)} осквернено — Демоническое Оружие</div>
      <div class="dc-line">Связывание ${binding} · W.b демона ${wb} · +${wb} к Dmg/Pen · Reinforced · теряет Primitive/Sanctified.</div>
      <div class="dc-props">${propHtml}</div>
      <div class="dc-foot">Игнорирует T.b и иммунитеты Daemonic/Stuff of Nightmares; не тратит боеприпасы; игнорирует Haywire.</div>
    </div>`
  }, chatMode()));
  app._defileLastSuccess = null;
  app.render(false);
}

export function wireDefileListeners(app, el, rr) {
  const D = app.defile;
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const dz = el.querySelector("[data-defiledrop]");
  if (dz) {
    dz.addEventListener("dragover", ev => { ev.preventDefault(); dz.classList.add("dragover"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
    dz.addEventListener("drop", async ev => {
      ev.preventDefault(); dz.classList.remove("dragover");
      try {
        const data = JSON.parse(ev.dataTransfer.getData("text/plain"));
        let item = null;
        if (data?.uuid) item = await fromUuid(data.uuid);
        if (item?.documentName === "Item" && item.type === "weapon") {
          ensureCache(app);
          D.weaponUuid = item.uuid;
          if (item.pack) app._defileWeaponCache.set(item.uuid, item);
          else app._defileWeaponCache.delete(item.uuid);
          app._defileLastSuccess = null;
          rr();
        } else {
          ui.notifications?.warn("Перетащите предмет типа «оружие».");
        }
      } catch (err) {
        console.warn("warhammer-dbc | defile drop:", err);
        ui.notifications?.warn("Не удалось прочитать перетащенный объект.");
      }
    });
  }
  el.querySelector("[data-act=defileClear]")?.addEventListener("click", () => {
    D.weaponUuid = "";
    app._defileLastSuccess = null;
    clearDefileCache(app);
    rr();
  });
  el.querySelectorAll("[data-defgod]").forEach(b => b.addEventListener("click", () => { D.god = b.dataset.defgod; rr(); }));
  el.querySelector("[name=defFormula]")?.addEventListener("change", e => {
    D.demonFormula = e.target.value;
    const f = DEMON_INF_FORMULAS.find(x => x.key === e.target.value);
    if (f) D.demonWb = f.wb;
    rr();
  });
  el.querySelector("[name=defDemonName]")?.addEventListener("change", e => { D.demonName = e.target.value; });
  el.querySelector("[name=defWb]")?.addEventListener("change", e => { D.demonWb = Math.max(1, num(e.target.value, 1)); rr(); });
  el.querySelector("[name=defInf]")?.addEventListener("change", e => { D.demonInf = Math.max(0, num(e.target.value)); rr(); });
  el.querySelector("[name=defBinding]")?.addEventListener("change", e => { D.binding = Math.max(0, num(e.target.value)); rr(); });
  el.querySelector("[name=defRitualist]")?.addEventListener("change", e => { D.ritualistId = e.target.value; D.skillValue = ""; rr(); });
  el.querySelector("[name=defSkill]")?.addEventListener("change", e => { D.skillValue = e.target.value; rr(); });
  el.querySelector("[name=defIronwork]")?.addEventListener("change", e => { D.ironwork = clamp(num(e.target.value), 0, 30); rr(); });
  el.querySelector("[name=defGmMod]")?.addEventListener("change", e => { D.gmMod = num(e.target.value); rr(); });
  el.querySelector("[name=defSacrifice]")?.addEventListener("change", e => { D.sacrificedAssist = Math.max(0, num(e.target.value)); rr(); });
  el.querySelector("[name=defTrueName]")?.addEventListener("change", e => { D.trueNameKnown = e.target.checked; rr(); });
  el.querySelector("[name=defWilling]")?.addEventListener("change", e => { D.demonWilling = e.target.checked; rr(); });
  el.querySelectorAll("[data-defres]").forEach(cb => cb.addEventListener("change", e => { D.resonance[cb.dataset.defres] = e.target.checked; rr(); }));
  el.querySelector("[data-act=defileRitual]")?.addEventListener("click", () => app._defileRitual());
  el.querySelector("[data-act=defileApply]")?.addEventListener("click", () => app._defileApply());
}
