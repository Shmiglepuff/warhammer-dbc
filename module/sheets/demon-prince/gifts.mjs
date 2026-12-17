// module/sheets/demon-prince/gifts.mjs
// Покупка, авто-генерация предметов и жертвование Демоническими Дарами (корбук 462–464).

import { dpGiftsFor, dpGiftCost, DP_GIFT_NOTE } from "../../constants/demon-prince.mjs";
import { esc } from "../../helpers/html.mjs";

// Дары с полной автоматизацией (создают предметы / меняют числа при взятии).
export const DP_AUTO_GIFTS = new Set([
  "vitality", "daemonName", "chaosArmour", "daemonAura", "daemonFlight", "realityAnchor",
  "immortalMight", "warpflameHalo", "soulRip", "searingGaze", "indestructible"
]);

// Метки характеристик (для Бессмертной Мощи / союзной хар-ки Возвышения).
export const DP_CHAR_LABELS = Object.freeze({
  ws: "Ближний бой (WS)", bs: "Стрельба (BS)", s: "Сила (S)", t: "Стойкость (T)",
  ag: "Ловкость (Ag)", int: "Интеллект (Int)", per: "Восприятие (Per)",
  wp: "Сила Воли (WP)", fel: "Общение (Fel)"
});

export async function pickChoice(title, choices) {
  const opts = Object.entries(choices)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`)
    .join("");
  return foundry.applications.api.DialogV2.prompt({
    window: { title },
    classes: ["warhammer-dbc", "wh-holo"],
    rejectClose: false,
    content: `<label>${esc(title)}: <select name="c">${opts}</select></label>`,
    ok: { label: "Выбрать", callback: (_ev, btn) => btn.form.elements.c.value }
  }).catch(() => null);
}

// Строит предметы, создаваемые Демоническим Даром (помечены flag dpGift=giftId).
export function buildGiftItems(def, giftId, favorAtBuy, x, extra) {
  const flags = { "warhammer-dbc": { dpGift: giftId } };
  const trait = (name, benefit, effects = {}, rating = null, img = "icons/svg/aura.svg") => ({
    name, type: "trait", img, flags,
    system: {
      description: "", benefit, source: "Демонический Дар",
      hasRating: rating != null, rating: rating ?? 0, hasRating2: false, rating2: 0,
      effects: {
        charBonusStat: "", charBonusValue: 0, charBonuses: [], charValueBonuses: [],
        armourAll: 0, fearRating: 0, sizeMod: 0, initMod: 0, speedMod: 0, ...effects
      }
    }
  });
  const shield = (name, ratingMax, desc, shieldType = "dome") => ({
    name, type: "forcefield", img: "icons/svg/aura.svg", flags,
    system: {
      description: desc, shieldNature: "warp", shieldType, ratingMin: 1, ratingMax,
      overloadThreshold: 0, currentRating: ratingMax, isSpecialRating: false, equipped: true,
      status: "active", quality: "best", availability: 0, weight: 0
    }
  });
  const pistol = (name, extraSys, props) => ({
    name, type: "weapon", img: "icons/svg/explosion.svg", flags,
    system: {
      description: "", notes: "", weaponClass: "pistol", weaponType: "psychic", range: 30,
      balance: 0, reload: "—", magazineCur: 0, magazineMax: 0, rof_single: 1, rof_semi: 0, rof_full: 0,
      damage: "", damageType: "energy", penetration: 0, quality: "best", availability: 0, weight: 0,
      attackBonus: 0, special: "Clip ∞; может использовать WS вместо BS", equipped: true,
      weaponProps: props, ...extraSys
    }
  });

  switch (def.key) {
    case "chaosArmour": {
      const modLabel = { spikes: "Шипы", reflec: "Отражающая", ceramite: "Керамит", ablative: "Аблативная" }[extra.armourMod] || "Керамит";
      return {
        items: [{
          name: `Броня Хаоса (${modLabel})`, type: "armor", img: "icons/svg/shield.svg", flags,
          system: {
            description: `Соткана из энергий Варпа (Daemonic Armament). Модификация: ${modLabel}. Смена модификации — свободное действие + Очко Бесчестия.`,
            notes: "", armorType: "power", stacks: false, maxAgility: 100, equipped: true,
            head: 12, body: 12, leftArm: 12, rightArm: 12, leftLeg: 12, rightLeg: 12,
            quality: "best", availability: 0, weight: 0, properties: [], strengthBonus: 0, wpBonus: 0
          }
        }],
        notes: [`Создана Броня Хаоса 12/12/12/12 (${modLabel}).`]
      };
    }
    case "daemonAura":
      return {
        items: [shield("Демоническая Аура", 30, "Не перегружающийся сквозной чародейский щит 1-30. Вкл/выкл свободным действием.", "through")],
        notes: ["Создан щит «Демоническая Аура» 1-30 (сквозной, не перегружается)."]
      };
    case "warpflameHalo": {
      const rmax = 10 * Math.max(1, favorAtBuy);
      const haloShield = shield("Нимб Варп-Пламени", rmax, `Не перегружающийся чародейский щит-купол 1-${rmax} (10×текущий Фавор). Пока активен — все рукопашные атаки получают Flame.`);
      haloShield.flags["warhammer-dbc"].dpGiftKey = "warpflameHalo";
      return {
        items: [haloShield],
        notes: [`Создан щит «Нимб Варп-Пламени» 1-${rmax}.`]
      };
    }
    case "daemonFlight":
      return {
        items: [trait("Flyer (2×A.b)", "Трейт Flyer: скорость полёта = 2×A.b. Крылья декоративны и для полёта не нужны.", { flyerAgMult: 2 }, 2, "icons/svg/wing.svg")],
        notes: ["Добавлен Трейт Flyer (2×A.b)."]
      };
    case "soulRip":
      return {
        items: [pistol("Вырывание Души — Siphon Soul",
          { weaponType: "psychic", range: 30, damage: "3d10", penetration: 0, description: "Пистолет-душелов Слаанеш: вырывает душу и вручает её Богу." },
          [{ key: "independent" }, { key: "shocking" }, { key: "tearing" }, { key: "warpWeapon" }])],
        notes: ["Создано оружие «Siphon Soul» (3d10 E, Pen 0, Clip ∞)."]
      };
    case "searingGaze":
      return {
        items: [pistol("Пылающий Взор — Searing Gaze",
          { weaponType: "melta", range: 120, damage: "2d10+16", penetration: 8, description: "Пламя гнева Кхорна в глазницах." },
          [{ key: "felling", rating: 4 }, { key: "flame" }, { key: "independent" }, { key: "melta" }, { key: "recharge" }])],
        notes: ["Создано оружие «Searing Gaze» (2d10+16 E, Pen 8, Felling 4)."]
      };
    case "indestructible":
      return {
        items: [
          trait("Size (+1) / Неуничтожимый", "Туша разбухает: +1 к Размеру.", { sizeMod: 1 }, 1),
          trait("Regeneration (7)", "Регенерация (7): авто-восстановление Ран без тестов в начале Хода.", {}, 7),
          trait("Бремя Колосса (−15 A)", "Масса лишает подвижности: −15 к Ловкости; теряет способность к полёту, если была.",
            { charValueBonuses: [{ stat: "ag", value: -15 }] })
        ],
        notes: ["Неуничтожимый: Size +1, Regeneration (7), A −15 применены."]
      };
    case "immortalMight": {
      const lbl = DP_CHAR_LABELS[extra.stat] || extra.stat;
      return {
        items: [trait(`Unnatural ${lbl} (+${x})`,
          `Сверхъестественная характеристика: +${x} к ${lbl}.b (бонусные Успехи). Повтор для той же характеристики заменяет старый.`,
          { charBonuses: [{ stat: extra.stat, value: x }] }, x)],
        notes: [`Unnatural ${lbl} (+${x}) применён (движок считает бонус).`]
      };
    }
  }
  return { items: [] };
}

export async function buyDemonPrinceGift(sheet, ev) {
  const actor = sheet.actor;
  const key = ev.currentTarget.closest("[data-gift]")?.dataset.gift;
  const godKey = actor.system.allegiance || "undivided";
  const def = dpGiftsFor(godKey).find(g => g.key === key);
  if (!def) return;

  const gifts = foundry.utils.deepClone(actor.system.dp?.gifts || []);
  const owned = gifts.filter(g => g.key === key).length;
  if (def.unique && owned) return ui.notifications.warn("Этот Дар можно взять только один раз.");
  let cost = dpGiftCost(def, owned);
  let x = 0;

  if (def.variable) {
    const rawX = Number(await foundry.applications.api.DialogV2.prompt({
      window: { title: def.label },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<p>${esc(def.text)}</p><label>X (Фавор): <input type="number" name="x" value="1" min="1" step="1" autofocus/></label>`,
      ok: { label: "Взять дар", callback: (_ev, btn) => btn.form.elements.x.value }
    }).catch(() => 0));
    x = Math.floor(rawX);
    if (!Number.isInteger(x) || x < 1) return;
    cost = x;
  }

  const extra = {};
  if (def.key === "immortalMight") {
    extra.stat = await pickChoice("Бессмертная Мощь — Характеристика", DP_CHAR_LABELS);
    if (!extra.stat) return;
  }
  if (def.key === "chaosArmour") {
    extra.armourMod = await pickChoice("Броня Хаоса — модификация",
      { spikes: "Шипы", reflec: "Отражающая", ceramite: "Керамит", ablative: "Аблативная" });
    if (!extra.armourMod) return;
  }

  const favor = Math.max(0, Number(actor.system.dp?.favor) || 0);
  if (favor < cost) return ui.notifications.warn(`Недостаточно Фавора: нужно ${cost}, есть ${favor}.`);

  const giftId = foundry.utils.randomID();
  let removeItemIds = [];
  if (def.key === "immortalMight") {
    const prior = gifts.filter(g => g.key === "immortalMight" && g.stat === extra.stat);
    removeItemIds = actor.items
      .filter(i => prior.some(p => i.getFlag("warhammer-dbc", "dpGift") === p.id)).map(i => i.id);
    for (const p of prior) { const ix = gifts.indexOf(p); if (ix >= 0) gifts.splice(ix, 1); }
  }

  const entry = { id: giftId, key: def.key, god: def.god, name: def.label, paid: cost, x, noSacrifice: !!def.noSacrifice };
  if (def.key === "immortalMight") entry.name = `Бессмертная Мощь: Unnatural ${DP_CHAR_LABELS[extra.stat]}`;
  if (extra.stat) entry.stat = extra.stat;
  gifts.push(entry);
  const upd = { "system.dp.gifts": gifts, "system.dp.favor": favor - cost };

  const notes = [];
  let woundsDelta = 0;
  if (def.key === "vitality")      { woundsDelta = 10; notes.push("Максимум Ран +10."); }
  if (def.key === "indestructible") { woundsDelta = 20; notes.push("+1 Размер, +20 Ран, Regeneration (7), −15 A, теряет полёт."); }
  if (woundsDelta) {
    entry.woundsDelta = woundsDelta;
    const baseMax = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds?.max) || 0;
    upd["system.wounds.max"] = baseMax + woundsDelta;
  }
  if (def.key === "daemonName") {
    const inf = actor.system.characteristics?.inf ?? {};
    if ((inf.total ?? 0) < 100) upd["system.characteristics.inf.base"] = (Number(inf.base) || 0) + Math.min(5, 100 - (inf.total ?? 0));
    upd["system.dp.syllables"] = (Number(actor.system.dp?.syllables) || 0) + 1;
    notes.push("Бесчестие +5 (до 100), +1 слог Истинного Имени. Эффекты, использовавшие старое Имя, разорваны.");
  }

  const built = buildGiftItems(def, giftId, Math.max(0, favor - cost), x, extra);
  (built.notes || []).forEach(n => notes.push(n));

  if (removeItemIds.length) await actor.deleteEmbeddedDocuments("Item", removeItemIds);
  await actor.update(upd);
  if (built.items?.length) await actor.createEmbeddedDocuments("Item", built.items);

  await sheet._dpCard(`⛧ ДАР ${def.god === "common" ? "ХАОСА" : esc(sheet._god.gen.toUpperCase())} — ${esc(def.label)}${x ? ` (X=${x})` : ""}`, [
    `<i>${esc(DP_GIFT_NOTE)}</i>`,
    esc(def.text),
    `Потрачено Фавора: <b>${cost}</b>. Остаток: <b>${favor - cost}</b>.`,
    ...notes.map(n => `<b>${esc(n)}</b>`)
  ]);
}

export async function sacrificeDemonPrinceGift(sheet, ev) {
  const actor = sheet.actor;
  const id = ev.currentTarget.closest("[data-gift-id]")?.dataset.giftId;
  const gifts = foundry.utils.deepClone(actor.system.dp?.gifts || []);
  const idx = gifts.findIndex(g => g.id === id);
  if (idx < 0) return;
  const gift = gifts[idx];
  if (gift.noSacrifice) return ui.notifications.warn("Этим даром нельзя жертвовать — лишь Бог-патрон может отнять его.");

  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Жертвование даром" },
    classes: ["warhammer-dbc", "wh-holo"],
    rejectClose: false,
    content: `<p>Пожертвовать даром <b>${esc(gift.name)}</b>? Вернётся половина (окр.▼) потраченного Фавора (${Math.floor((gift.paid || 0) / 2)}), но Фавор не поднимется выше 5.</p>`
  }).catch(() => false);
  if (!ok) return;

  gifts.splice(idx, 1);
  const favor = Math.max(0, Number(actor.system.dp?.favor) || 0);
  const refund = Math.floor((gift.paid || 0) / 2);
  const newFavor = favor >= 5 ? favor : Math.min(5, favor + refund);
  const upd = { "system.dp.gifts": gifts, "system.dp.favor": newFavor };

  if (gift.woundsDelta) {
    const wm = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds?.max) || 0;
    upd["system.wounds.max"] = Math.max(0, wm - gift.woundsDelta);
  }

  const itemIds = actor.items.filter(i => i.getFlag("warhammer-dbc", "dpGift") === gift.id).map(i => i.id);
  if (itemIds.length) await actor.deleteEmbeddedDocuments("Item", itemIds);

  await actor.update(upd);
  await sheet._dpCard(`🕯 ЖЕРТВОВАНИЕ — ${esc(gift.name)}`, [
    "Дар растворяется в эфире за считанные минуты единения с Богом.",
    `Возвращено Фавора: <b>${newFavor - favor}</b> (половина от ${gift.paid || 0}, окр.▼, не выше 5 текущего).`
  ]);
}
