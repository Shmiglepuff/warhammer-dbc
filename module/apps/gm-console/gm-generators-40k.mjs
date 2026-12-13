// module/apps/gm-console/gm-generators-40k.mjs
// Генераторы ГМ Warhammer 40k «Под Ключ»:
//  1. Кузница Тайников (реальные предметы из 23 компендиумов -> Стол Лута в чат)
//  2. Скейлер Противников (клонирование и усиление/мутация NPC мира)
//  3. Конструктор Контракта / Операции 40k -> 1-клик загрузка в Хаб Кампании (Эпизод + 3 зацепки + Фронт с Часами)

import {
  GMC_TPL, esc, safeImg, compareRu, makeAppBase, decorateApp, refuse, randomId, ensureGmcTemplates
} from "./util.mjs";
import { postSimpleCard } from "./cards.mjs";
import { postTableLoot } from "./quick-actions.mjs";
import { readCampaignHub, saveCampaignHub } from "./campaign-hub.mjs";
import { createClock } from "./clocks-timers.mjs";
import { rollBuiltin40kTable } from "./adapter.mjs";

const BaseApp = makeAppBase();
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export const LOOT_ARCHETYPES_40K = Object.freeze({
  smuggler:   { label: "Схрон контрабандистов Улья",      packs: ["warhammer-dbc.weapons", "warhammer-dbc.ammunition", "warhammer-dbc.gear", "warhammer-dbc.chemistry"] },
  guard:      { label: "Оружейная Гвардии / Арбитес",     packs: ["warhammer-dbc.weapons", "warhammer-dbc.armor", "warhammer-dbc.ammunition", "warhammer-dbc.weapon-mods"] },
  mechanicum: { label: "Тайник Адептус Механикум",        packs: ["warhammer-dbc.implants", "warhammer-dbc.tools", "warhammer-dbc.gear", "warhammer-dbc.armor-mods"] },
  coldTrade:  { label: "Кейс Холодного Торговца",         packs: ["warhammer-dbc.weapons", "warhammer-dbc.shields", "warhammer-dbc.implants", "warhammer-dbc.chemistry"] },
  reliquary:  { label: "Реликварий Экклезиархии",         packs: ["warhammer-dbc.shields", "warhammer-dbc.armor", "warhammer-dbc.armour-systems", "warhammer-dbc.gear"] },
  chaos:      { label: "Алтарь Еретиков / Культа",        packs: ["warhammer-dbc.weapons", "warhammer-dbc.chemistry", "warhammer-dbc.weapon-mods", "warhammer-dbc.gear"] },
  deathcult:  { label: "Схрон Культа Смерти",             packs: ["warhammer-dbc.weapons", "warhammer-dbc.weapon-mods", "warhammer-dbc.gear", "warhammer-dbc.chemistry"] },
  voidship:   { label: "Отсек пустотного судна",          packs: ["warhammer-dbc.tools", "warhammer-dbc.gear", "warhammer-dbc.ammunition", "warhammer-dbc.ship-components"] }
});

export const SCALER_TEMPLATES_40K = Object.freeze({
  minion:  { label: "Истощённый / Массовка (×0.5 ран, −5 статы)", prefix: "Измотанный", hpMult: 0.5,  statDelta: -5, armorDelta: -1 },
  veteran: { label: "Ветеран (+30% ран, +10 статы, +2 броня)",    prefix: "Ветеран:",   hpMult: 1.3,  statDelta: 10, armorDelta: 2 },
  mutant:  { label: "Отмеченный Варпом (+45% ран, +10 WS/T, +2)", prefix: "Осквернённый:", hpMult: 1.45, statDelta: 10, armorDelta: 2 },
  boss:    { label: "Чемпион / Босс (+75% ран, +15 статы, +4)",   prefix: "Чемпион:",   hpMult: 1.75, statDelta: 15, armorDelta: 4 }
});

const MISSION_PATRONS = [
  "Инквизитор Ордо Еретикус с закрытым мандатом",
  "Династия Вольного Торговца на грани банкротства",
  "Магос-Эксплоратор Адептус Механикум",
  "Лорд-Губернатор пограничного улья",
  "Синдикат Холодного Торговца из нижних доков",
  "Тёмный апостол / агент скрытой кабалы"
];
const MISSION_LOCATIONS = [
  "Заброшенный мануфакторум в токсичной зоне подулья",
  "Дрейфующий космический скиталец на краю системы",
  "Орбитальная ретрансляционная станция Астропатов",
  "Гробница-реликварий под собором Экклезиархии",
  "Ледяная шахта штрафного мира",
  "Карантинная палуба торгового галеона"
];
const MISSION_OBJECTIVES = [
  "Извлечь зашифрованный инфо-носитель до прибытия карательной группы",
  "Ликвидировать или захватить живьём лидера еретической ячейки",
  "Запечатать прорыв Завесы и прервать ритуал призыва",
  "Сопроводить пропавшего навигатора сквозь оцеплённый сектор",
  "Установить маяки саботажа на плазменных реакторах врага",
  "Выяснить судьбу пропавшей экспедиции и забрать археотех"
];
const MISSION_TWISTS = [
  "Наниматель сам причастен к ереси и планирует зачистить свидетелей",
  "В секторе одновременно действует конкурирующая ячейка Инквизиции / ксеносов",
  "Объект миссии — приманка, а настоящая цель уже покидает систему",
  "Внутри локации заперт нестабильный демон-машина, пробуждающийся при тревоге",
  "Местный гарнизон СПО уже подкуплен или заражён генокультом"
];
const MISSION_CLUES = [
  "Обгоревшая вокс-запись с координатами скрытого шлюза и паролем допуска",
  "Редкие гильзы нестандартного калибра — ведут к конкретному оружейнику",
  "Выживший техно-адепт, бормочущий бинарный код деактивации турелей",
  "Поддельный вексель Администратума с печатью влиятельного дома",
  "Следы озона и инея на переборках — Завеса здесь истончена до предела",
  "Перехваченная сводка ауспекса с маршрутом ночных патрулей"
];

/** Сгенерировать структурированный контракт 40k (100% Node-тестируемо). */
export function generateMissionBlueprint(titleHint = "") {
  const shuffledClues = [...MISSION_CLUES].sort(() => Math.random() - 0.5).slice(0, 3);
  const xp = pick([200, 300, 400, 500]);
  const pf = pick([1, 1, 2, 3]);
  return {
    title: titleHint || `Операция «${pick(["Багровый Пепел", "Железный Саван", "Эхо Пустоты", "Чёрный Реликварий", "Сломанная Печать", "Холодный Свет"])}»`,
    patron: pick(MISSION_PATRONS),
    location: pick(MISSION_LOCATIONS),
    objective: pick(MISSION_OBJECTIVES),
    twist: pick(MISSION_TWISTS),
    clues: shuffledClues,
    xp,
    pf,
    rewardText: `${xp} XP · +${pf} Фактор Прибыли`
  };
}

/** Собрать случайный тайник из реальных компендиумов warhammer-dbc и выложить в Стол Лута. */
export async function generateLootCache40k({ archetype = "smuggler", count = 4, title = "" } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Только для ГМа.");
  const arch = LOOT_ARCHETYPES_40K[archetype] || LOOT_ARCHETYPES_40K.smuggler;
  const qty = Math.max(1, Math.min(12, Number(count) || 4));
  const picked = [];

  for (let attempt = 0; attempt < qty * 3 && picked.length < qty; attempt++) {
    const packId = pick(arch.packs);
    const pack = globalThis.game.packs?.get?.(packId);
    if (!pack) continue;
    const idx = await pack.getIndex({ fields: ["img", "type"] });
    if (!idx.size) continue;
    const arr = [...idx];
    const entry = pick(arr);
    const doc = await pack.getDocument(entry._id).catch(() => null);
    if (!doc) continue;
    const raw = doc.toObject();
    delete raw._id;
    picked.push({
      id: randomId(6),
      name: doc.name,
      type: doc.type,
      img: safeImg(doc.img),
      qty: 1,
      itemData: raw
    });
  }
  if (!picked.length) return refuse("Не удалось подобрать предметы из компендиумов.");
  return postTableLoot({
    title: title || arch.label,
    note: `Случайный тайник (${arch.label})`,
    items: picked
  });
}

export function openGmGenerators(tab = "loot") {
  if (!globalThis.game?.user?.isGM) return refuse("Генераторы ГМа доступны только ведущему.");
  const existing = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-generators");
  const app = existing ?? new GmGeneratorsApp();
  if (tab) app.activeTab = tab;
  app.render({ force: true });
  return app;
}

export class GmGeneratorsApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-generators",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-gmc-app", "wh-gmc-generators"],
    window: { title: "Генераторы ГМ 40k «Под Ключ»", icon: "fa-solid fa-wand-magic-sparkles", resizable: true },
    position: { width: 660, height: 540 },
    actions: {
      setTab: GmGeneratorsApp.#onSetTab,
      rollLootCache: GmGeneratorsApp.#onRollLootCache,
      runScaler: GmGeneratorsApp.#onRunScaler,
      rollMission: GmGeneratorsApp.#onRollMission,
      pushMissionToHub: GmGeneratorsApp.#onPushMissionToHub,
      postMissionChat: GmGeneratorsApp.#onPostMissionChat
    }
  };

  static PARTS = { main: { template: `${GMC_TPL}/gm-generators.hbs` } };

  activeTab = "loot";
  mission = null;

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/gm-generators.hbs`]);
    const npcActors = (globalThis.game?.actors?.contents ?? [])
      .filter(a => (a.type === "character" || a.type === "daemon" || a.type === "demonPrince") && !a.hasPlayerOwner)
      .sort((a, b) => compareRu(a.name, b.name))
      .map(a => ({ id: a.id, name: a.name }));
    return {
      isLoot: this.activeTab === "loot",
      isScaler: this.activeTab === "scaler",
      isMission: this.activeTab === "mission",
      lootArchetypes: Object.entries(LOOT_ARCHETYPES_40K).map(([key, v]) => ({ key, label: v.label })),
      scaleTemplates: Object.entries(SCALER_TEMPLATES_40K).map(([key, v]) => ({ key, label: v.label })),
      npcActors,
      mission: this.mission
    };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    decorateApp(this.element);
  }

  static #onSetTab(_ev, target) { this.activeTab = target.dataset.tab || "loot"; this.render(); }

  static async #onRollLootCache() {
    const el = this.element;
    const archetype = el?.querySelector("select[name='lootArch']")?.value || "smuggler";
    const count = Number(el?.querySelector("input[name='lootCount']")?.value) || 4;
    const title = el?.querySelector("input[name='lootTitle']")?.value?.trim() || "";
    await generateLootCache40k({ archetype, count, title });
  }

  static async #onRunScaler() {
    const el = this.element;
    const actorId = el?.querySelector("select[name='scaleActor']")?.value;
    const tplKey = el?.querySelector("select[name='scaleTpl']")?.value || "veteran";
    const customName = el?.querySelector("input[name='scaleName']")?.value?.trim();
    const spawn = Boolean(el?.querySelector("input[name='scaleSpawn']")?.checked);
    const src = globalThis.game?.actors?.get?.(actorId);
    if (!src) return refuse("Выберите базового NPC из списка.");

    const tpl = SCALER_TEMPLATES_40K[tplKey] || SCALER_TEMPLATES_40K.veteran;
    const data = src.toObject();
    delete data._id;
    data.name = customName || `${tpl.prefix} ${src.name}`;
    if (data.system?.wounds) {
      const m = Math.max(1, Math.round((Number(data.system.wounds.max) || 12) * tpl.hpMult));
      data.system.wounds.max = m;
      data.system.wounds.value = m;
    }
    if (data.system?.characteristics) {
      for (const k of ["ws", "bs", "s", "t", "ag", "wp"]) {
        const b = Number(data.system.characteristics[k]?.base);
        if (Number.isFinite(b) && b > 0) data.system.characteristics[k].base = Math.max(10, b + tpl.statDelta);
      }
    }
    if (data.system?.armor) {
      for (const loc of ["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]) {
        data.system.armor[loc] = Math.max(0, (Number(data.system.armor[loc]) || 0) + tpl.armorDelta);
      }
    }
    const created = await globalThis.Actor.create(data);
    if (spawn && created && globalThis.canvas?.scene) {
      const grid = globalThis.canvas.grid?.size || 100;
      const piv = globalThis.canvas.stage?.pivot || { x: 1000, y: 1000 };
      const td = await created.getTokenDocument({ x: Math.round(piv.x / grid) * grid, y: Math.round(piv.y / grid) * grid, actorLink: false });
      await globalThis.canvas.scene.createEmbeddedDocuments("Token", [td.toObject()]);
    }
    globalThis.ui?.notifications?.info?.(`Создан «${created.name}»${spawn ? " и выставлен на сцену" : ""}.`);
    created?.sheet?.render?.(true);
  }

  static async #onRollMission() {
    const nm = await rollBuiltin40kTable("name40k", { silent: true });
    this.mission = generateMissionBlueprint(`Операция «${nm?.title || "Тёмный Сигнал"}»`);
    this.render();
  }

  static async #onPushMissionToHub() {
    if (!this.mission) return;
    const hub = readCampaignHub();
    const m = this.mission;
    hub.session.beats.push({
      id: randomId(8), done: false, title: m.title,
      summary: `${m.patron} · ${m.location}. Цель: ${m.objective} (Поворот: ${m.twist})`,
      sceneId: "", playlistId: "", veilDelta: 0, terror: "", light: "", soundKey: ""
    });
    for (const c of m.clues) hub.session.secrets.push({ id: randomId(6), text: c, done: false });
    const clk = await createClock({ name: m.title, segments: 6, color: "crimson", pinned: false, visibleToPlayers: false });
    hub.fronts.push({ id: randomId(8), name: m.title, goal: m.twist, portents: `Наниматель: ${m.patron}\nЛокация: ${m.location}`, clockId: clk?.id || "" });
    await saveCampaignHub(hub);
    globalThis.ui?.notifications?.info?.(`Операция «${m.title}» загружена в Хаб Кампании (+эпизод, +3 зацепки, +фронт с часами)!`);
  }

  static async #onPostMissionChat() {
    if (!this.mission) return;
    const m = this.mission;
    const body = `<p><b>Заказчик:</b> ${esc(m.patron)}<br><b>Локация:</b> ${esc(m.location)}<br><b>Цель:</b> ${esc(m.objective)}<br><b>Поворот:</b> ${esc(m.twist)}<br><b>Награда:</b> ${esc(m.rewardText)}</p>`
      + `<ul>${m.clues.map(c => `<li>${esc(c)}</li>`).join("")}</ul>`;
    await postSimpleCard(null, m.title, body, { subtitle: "Операция 40k (ГМу)", icon: "fa-solid fa-scroll", messageMode: "gm" });
  }
}
