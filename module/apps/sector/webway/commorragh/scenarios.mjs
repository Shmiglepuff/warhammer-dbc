import {
  COMMORRAGH_STRATA_MAP, COMMORRAGH_LINK_TYPES, makeDioramaId
} from "../webway-diorama-data.mjs";
import { core, nodeFields, linkFields, campaignFields, str } from "./fields.mjs";

// Table 8 in the campaign's «Аэльдари. Ответвления». Keep indices stable for files
// created in the standalone Atlas. Buildings, owners and hooks are editable defaults.
export const origins = Object.freeze([
  "Врата Кхейна", "Высокий Коммораг", "Испытание Корлуп", "Костяные Отвалы",
  "Муравейник", "Нижний Коммораг", "Пандаймон", "Порт Кармир", "Порт Потерянных Душ",
  "Порт Таварр", "Река Кхейидес", "Сабельные Марки", "Сек Маэгра", "Сердцевина",
  "Скрытый Клинок", "Средняя Тьма", "Старый Город", "Элиндрах"
]);

export const traits = Object.freeze([
  ["khaines_gate", "abyss", "warp_anomaly", "Печать в глубине. Кто имеет право знать о её состоянии?"],
  ["black_heart_citadel", "high", "black_heart", "Верхушки шпилей. Чья свита имеет право на посадку?"],
  ["skyboard_coliseum", "mid", "red_grief", "Трасса от шпилей до низов. Выведите гонщиков через карманный мир."],
  ["bone_pits", "underbelly", "prophets_of_flesh", "Костяной театр. Чьи останки недавно появились в стене?"],
  ["sprawls_ruin", "low", "null_city", "Приют Иссушенных. Кто распоряжается проходом в обход патрулей?"],
  ["slave_promenade", "low", "null_city", "Старые торговые платформы. Какие привилегии до сих пор признают докеры?"],
  ["subrealm_island", "mid", "iron_thorn", "Владение Железного Шипа. Какая верфь сорвала поставку?"],
  ["obsidian_starport", "mid", "flayed_skull", "Спорный порт. Кто осмелился привезти золото?"],
  ["obsidian_starport", "mid", "black_heart", "Грузовые причалы и рейдерские стапели. Где исчез корабль?"],
  ["vertinex_hangar", "mid", "reaving_tempest", "Следы вторжения орков. Кому нужен затопленный ангар?"],
  ["subrealm_island", "low", "null_city", "Дайте реке несколько выходов. К какому мосту вынесло улику?"],
  ["subrealm_island", "high", "dying_sun", "Карманная планета. Кому теперь приносит клятву местная знать?"],
  ["null_city_enclave", "low", "null_city", "Фронт наёмников. Кто продаёт безопасный коридор сегодня?"],
  ["foundations_monument", "mid", "black_heart", "Руины прежнего центра. Что скрывает постамент одной из статуй?"],
  ["archon_bastion", "low", "black_heart", "Охрана портов. Кто сменил пароль перед возвращением флота?"],
  ["scourge_aerie", "mid", "scourges", "Воздушная территория банд. Кто объявил охоту на курьера?"],
  ["archon_bastion", "low", "obsidian_rose", "Древнее производство. Кто остановил смену?"],
  ["aelindrach_rift", "underbelly", "mandrakes", "Граница теней. На чьё отражение отозвались мандрагоры?"]
].map(Object.freeze));

export function place(origin = -1, x = 0, z = 0, realm = core, id = makeDioramaId()) {
  const [archetype, stratum, factionId] = traits[origin] || ["kabal_spire", "mid", "black_heart"];
  return {
    id, name: origins[origin] || "Новый шпиль",
    ...nodeFields({ origin, realm: [6, 9, 11, 17].includes(origin) ? origins[origin] : realm }),
    archetype, stratum, factionId, x, z, y: COMMORRAGH_STRATA_MAP[stratum].elevationY,
    rotationY: 0, scale: 1, inverted: archetype === "inverted_spire", threatLevel: 3,
    gmOnly: origin === 0, ruler: "", lore: "", subtitle: ""
  };
}

export function route(fromId, toId, type = "webway", id = makeDioramaId("dl")) {
  if (!Object.hasOwn(COMMORRAGH_LINK_TYPES, type)) throw new Error("Неизвестный вид перехода.");
  return { id, fromId, toId, type, label: COMMORRAGH_LINK_TYPES[type].name, ...linkFields() };
}

export function blank(title = "Моя Комморра") {
  return {
    id: "commorragh", title: str(title) || "Моя Комморра", subtitle: "",
    skyMood: "commorragh", hasRiver: false, hasTraffic: true,
    campaign: campaignFields(), nodes: [], links: []
  };
}

export function sample() {
  const p = blank("Час чёрного солнца");
  p.hasRiver = true;
  function add(origin, id, x, z, extra = {}) {
    p.nodes.push({ ...place(origin, x, z, core, id), ...extra });
  }
  add(8, "harbour", -4, 9, {
    scale: 1.26, ruler: "Смотрительница Вейр",
    lore: "Над причальными иглами горят три огня. Последний конвой вернулся без флагмана.",
    notes: "Свидетель прячется у тайной лестницы. Перекройте причал после третьего сигнала."
  });
  add(1, "crown", -14, -21, { scale: 1.35, name: "Иглы Чёрного Сердца", threatLevel: 5 });
  add(2, "loop", 22, -24, { y: 6 });
  add(6, "forge", 53, -36, { y: 4, scale: 1.14 });
  add(12, "null", -51, 18, { scale: 1.1 });
  add(17, "shadow", 44, 25, { threatLevel: 5 });
  add(14, "watch", -50, -41, { y: -10 });
  add(15, "dusk", -33, 1, { archetype: "inverted_spire", inverted: true, y: 3 });
  add(10, "river", -21, 37, { name: "Переправа Кхейидес", scale: .85 });
  add(-1, "pit", 28, 11, {
    name: "Арена Осколков", archetype: "grand_crucibael", factionId: "cult_of_strife", y: -4, scale: 1.15
  });
  add(0, "seal", 13, 39, {
    y: -27, scale: .9, notes: "Печать не ведёт в обычный маршрут Паутины. Охрану можно подкупить."
  });
  add(7, "gilt", 51, -5, { y: 2 });
  function link(a, b, t = "skybridge", extras = {}) {
    p.links.push({ ...route(a, b, t, a + "-" + b), ...extras });
  }
  link("watch", "dusk", "chainbridge");
  link("watch", "crown");
  link("dusk", "harbour", "chainbridge");
  link("dusk", "null", "raid_route");
  link("crown", "harbour");
  link("crown", "loop", "raid_route", { oneway: true });
  link("loop", "forge", "webway");
  link("forge", "gilt", "webway", { closed: true });
  link("loop", "pit", "raid_route");
  link("gilt", "pit");
  link("harbour", "pit");
  link("harbour", "river", "chainbridge");
  link("null", "river", "chainbridge");
  link("river", "seal", "webway", { hidden: true });
  link("pit", "shadow", "webway");
  link("shadow", "harbour", "webway", { hidden: true, label: "Зеркало смотрительницы", oneway: true });
  return p;
}

export function race() {
  const p = blank("Ставка на Корлуп");
  p.hasRiver = true;
  // Screen bands on an oblique projection. Each sector has its own local altitude.
  const points = [
    [16,64], [-45,-34], [4,-34], [-12,39], [-65,42], [-41,27], [63,-40], [37,-11], [-12,4],
    [67,3], [15,22], [-71,-18], [47,34], [-15,-24], [-68,9], [-39,-3], [72,56], [43,60]
  ];
  function add(i, id, x, v, extras = {}) {
    const n = { ...place(i, x, 0, core, id), ...extras };
    n.z = Math.round(Math.max(-92, Math.min(92, (v + n.y * .8) / .6)) * 10) / 10;
    p.nodes.push(n);
  }
  points.forEach(([x, y], i) => add(i, "origin-" + i, x, y, { notes: traits[i][3] }));
  const realm = "Осколок Корлуп";
  add(-1, "hollow", 34, -40, {
    name: "Сломанная дуга", archetype: "webway_gate", factionId: "red_grief",
    realm, y: 5, lore: "Над стартовой аркой погас последний маяк."
  });
  add(-1, "blade", 8, -9, {
    name: "Гребень лезвий", archetype: "foundations_monument", factionId: "red_grief", realm, y: -4
  });
  add(-1, "exit", -41, 57, {
    name: "Обратная рампа", archetype: "skyboard_coliseum", factionId: "red_grief", y: -12
  });
  p.nodes[0].realm = "Запечатанный подъярус";
  const key = i => typeof i === "number" ? "origin-" + i : i;
  function link(a, b, type = "skybridge", attrs = {}) {
    p.links.push({ ...route(key(a), key(b), type, "road-" + p.links.length), ...attrs });
  }
  for (const [a, b] of [[1,13],[13,2],[13,8],[14,15],[15,8],[5,4],[8,10],[10,12],[12,16],[3,10],[3,5],[14,4],[5,15]]) {
    link(a, b, "chainbridge");
  }
  link(7, 9, "webway");
  link(9, 12, "webway");
  link(3, 17, "webway", { hidden: true, oneway: true, label: "Граница костей" });
  link(1, 11, "webway");
  link(6, 9, "webway");
  link(6, 7, "webway", { closed: true });
  link(10, 17, "webway", { hidden: true });
  link(3, 0, "webway", { hidden: true, closed: true, label: "Пост перед печатью" });
  link(12, 17, "webway");
  link(7, 8);
  link(1, 15);
  link(8, 5);
  link(2, 7);
  for (const [a, b, type, label] of [
    [1, 2, "raid_route", "Старт со шпиля"], [2, "hollow", "webway", "Первый створ"],
    ["hollow", "blade", "raid_route", "Гонка среди лезвий"], ["blade", "exit", "webway", "Нижний створ"],
    ["exit", 5, "raid_route", "Над рынком"], [5, 1, "raid_route", "Вертикальный финиш"]
  ]) link(a, b, type, { oneway: true, label });
  return p;
}
