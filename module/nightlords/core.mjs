// module/nightlords/core.mjs
// ════════════════════════════════════════════════════════════════════════
//  Liber Noctis — лёгкое ядро механик Повелителей Ночи (без текстов книги).
//  Кто считается Повелителем Ночи/слугой, состояние сцены (Ужас и свет),
//  личные флаги персонажа (Путь, Происхождение, Приговоры, Трофеи, Видение).
//  Тяжёлые данные книги (module/constants/nightlords-data.mjs) грузятся лениво.
// ════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/html.mjs";
import { hasElite, actorEliteList } from "../helpers/elites.mjs";
import { isNecrosmith } from "../constants/necrons/core.mjs";
import { sendGmRequest } from "../helpers/socket-auth.mjs";
import { hasDarkSightUniversal } from "../helpers/vision.mjs";
export { esc };
export const SYS = "warhammer-dbc";
export const SOCK = "system.warhammer-dbc";
export const NL_LEGION = "VIII";

/** Ленивая загрузка текстов книги. */
let _data = null;
export async function nlData() {
  if (!_data) _data = (await import("../constants/nightlords-data.mjs")).NL;
  return _data;
}

// ── Кто есть кто ──────────────────────────────────────────────────────────
const hasItem = (actor, type, re) => !!actor?.items?.some(i => i.type === type && re.test(i.name));

/** Кровь Нострамо: геносемя VIII — Оккулоб, Рок Ночного Призрака, видения. */
export function nlBlood(actor) { return actor?.system?.geneSeed?.legion === NL_LEGION; }
/** Культура «Тактика Террора»: своя (без чужой культуры) или перенятая — Приёмные Сыны (гл. III). */
export function nlCulture(actor) {
  const gs = actor?.system?.geneSeed || {};
  return (gs.cultureLegion || gs.legion) === NL_LEGION;
}
/** Приёмный Сын: культура VIII при чужом геносемени. («Облачёнными в Ночь» книга зовёт всех воинов Легиона.) */
export const isCloaked = (actor) => nlCulture(actor) && !nlBlood(actor);
/** Повелитель Ночи в широком смысле: по крови или по культуре. */
export function isNightLord(actor) { return nlBlood(actor) || nlCulture(actor); }
/** Путь (гл. V) следует из мировоззрения: Лоялист → Трон, Ренегат → Ренегат, Хаосит → Хаос. */
export function nlPath(actor) {
  return { loyalist: "loyal", renegade: "renegade", heretic: "chaos" }[actor?.system?.alignment] || "";
}
/** Смертный слуга Легиона — Черта «Отмеченный Ночью». */
export function isServant(actor) { return hasItem(actor, "trait", /Отмеченн(ый|ая) Ночью/i); }
/** Некрокузнец перенесён в Liber Aeternum (отдельная вкладка «НЕКРОКУЗНЯ»). Реэкспорт для совместимости. */
export { isNecrosmith };
/** Кто видит вкладку НОЧЬ (только Повелители Ночи и их смертные слуги; Некрокузнец — во вкладке «НЕКРОКУЗНЯ»). */
export function nightTabFor(actor) {
  return actor?.type === "character" && (isNightLord(actor) || isServant(actor));
}
/** Dark Sight: делегировано единому универсальному детектору module/helpers/vision.mjs. */
export function hasDarkSight(actor) {
  return hasDarkSightUniversal(actor);
}
/** Иммунитет к Ужасу сцены (гл. X «Те, кто не боится»). */
export function fearless(actor) {
  return hasItem(actor, "talent", /^Fearless\b|Бесстрашн/i)
    || hasItem(actor, "trait", /^(Daemonic|From Beyond)\b|Демоническ|Не От Мира/i)
    || ["daemon", "demonPrince"].includes(actor?.type);
}
export const hasTalent = (actor, en) => hasItem(actor, "talent", new RegExp(`^${en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"));
export const hasTrait  = (actor, re) => hasItem(actor, "trait", re);

// ── Свет (гл. IV «Тьма», корбук стр. 41: Слабый свет −10, Тьма −20/−30) ──
export const LIGHT = {
  bright: { key: "bright", label: "Яркий свет", icon: "sun",       melee: 0,   ranged: 0,   sight: -10 },
  normal: { key: "normal", label: "Свет",       icon: "sun-cloud", melee: 0,   ranged: 0,   sight: 0 },
  dim:    { key: "dim",    label: "Полутьма",   icon: "night-sky", melee: -10, ranged: -10, sight: 10 },
  dark:   { key: "dark",   label: "Тьма",       icon: "moon",      melee: -20, ranged: -30, sight: 20 }
};

// ── Состояние сцены ───────────────────────────────────────────────────────
const DEF_STATE = { terror: 0, light: "normal", shift: 0, acted: false, round: 0, used: [], log: [], showFear: null };
export function sceneState(scene = canvas?.scene ?? game.scenes?.viewed) {
  const s = scene?.getFlag(SYS, "night") || {};
  return { ...DEF_STATE, ...s, used: s.used || [], log: s.log || [] };
}

const DARKNESS_BY_LIGHT = { bright: 0, normal: 0.12, dim: 0.55, dark: 0.88 };

/**
 * Применить настройки Тьмы и Террора (Liber Noctis) сразу ко всем указанным сценам (группа / подгруппа Нексуса).
 * Возвращает число обновлённых сцен.
 */
export async function applyNightToScenes(sceneIds, opts = {}) {
  if (!game?.user?.isGM) return 0;
  const ids = [...new Set((sceneIds || []).filter(Boolean))];
  if (!ids.length) return 0;
  const light = LIGHT[opts.light] ? opts.light : undefined;
  const terror = opts.terror != null ? Math.max(0, Math.min(10, Math.round(Number(opts.terror) || 0))) : undefined;
  const shift = opts.shift != null ? (Number(opts.shift) < 0 ? -1 : Number(opts.shift) > 0 ? 1 : 0) : undefined;
  const showFear = opts.showFear !== undefined ? (opts.showFear === null ? null : Boolean(opts.showFear)) : undefined;
  const syncDarkness = Boolean(opts.syncDarkness);
  const reason = opts.reason || "Нексус: настройка Тьмы и Террора";
  let count = 0;

  await Promise.all(ids.map(async (sid) => {
    const sc = game.scenes?.get?.(sid);
    if (!sc) return;
    const op = { reason, logAlways: true };
    if (terror !== undefined) op.terror = { set: terror };
    if (light !== undefined) op.light = light;
    if (shift !== undefined) op.shift = shift;
    if (showFear !== undefined) op.showFear = showFear;
    if (opts.resetUsed) op.resetUsed = true;
    await applyNightOp(sc, op);
    if (syncDarkness && light !== undefined) {
      const darkLvl = DARKNESS_BY_LIGHT[light] ?? 0.12;
      try {
        await sc.update({ "environment.darknessLevel": darkLvl });
      } catch {
        try { await sc.update({ darkness: darkLvl }); } catch { /* ignore */ }
      }
    }
    count++;
  }));
  return count;
}
export const terrorOf = (scene) => sceneState(scene).terror;
export const lightOf  = (scene) => LIGHT[sceneState(scene).light] || LIGHT.normal;

/** Пороги Ужаса для сцены: Ультрамарины и т.п. сдвигают их (гл. X) — сдвиг хранится в state.shift. */
export function terrorTier(scene, shift = 0) {
  const t = terrorOf(scene);
  const s = Number(sceneState(scene).shift || 0) + shift;
  return { t, t3: t >= 3 + s, t6: t >= 6 + s, t9: t >= 9 + s };
}

/**
 * Изменение состояния сцены. ГМ пишет сам, игрок просит активного ГМа через аутентифицированный GM-релей.
 * op: { terror?: ±число | {set}, light?, used?: имя действия, acted?: true, reason, by }
 */
export async function nightOp(op, scene = canvas?.scene ?? game.scenes?.viewed) {
  if (!scene) return false;
  if (!game.user.isGM) {
    if (!game.users.activeGM) {
      ui.notifications.warn("Нужен ГМ в игре, чтобы менять Ужас сцены.");
      return false;
    }
    return sendGmRequest("nightOp", { sceneId: scene.id, op });
  }
  return applyNightOp(scene, op);
}

const _nightSceneQueues = new Map();

/** Сериализованное по сцене применение nightOp (исключает гонки RMW между хуками createChatMessage и updateCombat). */
export function applyNightOp(scene, op) {
  if (!scene) return Promise.resolve(null);
  const key = scene.id || scene;
  const prev = _nightSceneQueues.get(key) || Promise.resolve();
  const job = prev.catch(() => {}).then(() => _applyNightOpImpl(scene, op));
  const tail = job.catch(() => {}).finally(() => {
    if (_nightSceneQueues.get(key) === tail) _nightSceneQueues.delete(key);
  });
  _nightSceneQueues.set(key, tail);
  return job;
}

async function _applyNightOpImpl(scene, op) {
  const st = sceneState(scene);
  const before = st.terror;
  const oldLight = st.light;
  if (op.terror != null) {
    const v = typeof op.terror === "object" ? Number(op.terror.set) : st.terror + Number(op.terror);
    st.terror = Math.max(0, Math.min(10, Math.round(v) || 0));
  }
  // Контекар (Летопись Пепла, 5+ записей, не менее 2 истинных стратегических/символических объектов):
  // пока Контекар на сцене, Ужас не падает ниже 6 (кроме явного сброса сцены).
  if (!op.resetUsed && st.terror < 6 && scene?.tokens) {
    const hasAsh5 = [...scene.tokens].some(t => {
      const a = t.actor;
      if (!a || !hasElite(a, "Контекар")) return false;
      const con = a.getFlag?.(SYS, "nlCon");
      if (con?.sid !== scene.id || !Array.isArray(con.ashes) || con.ashes.length < 5) return false;
      const realCount = con.ashes.filter(entry => typeof entry === "string" || entry?.real !== false).length;
      return realCount >= 2;
    });
    if (hasAsh5) st.terror = Math.max(6, st.terror);
  }
  if (op.light && LIGHT[op.light]) st.light = op.light;
  if (op.shift != null) st.shift = Number(op.shift) || 0;
  if (op.showFear !== undefined) st.showFear = op.showFear === null ? null : Boolean(op.showFear);
  if (op.used) st.used = [...new Set([...st.used, op.used])];
  if (op.usedPush) st.used = [...st.used, op.usedPush];
  if (op.resetUsed) st.used = [];
  // Новый ужас в бою (действие, Приговор, трофеи) — тоже «действие»: в этом Раунде Ужас не гаснет.
  if (op.acted || (st.terror > before && game.combat?.started)) st.acted = true;
  if (op.round != null) { st.round = op.round; st.acted = false; }
  if (op.reason && (st.terror !== before || op.logAlways)) {
    st.log = [{ t: Date.now(), d: st.terror - before, v: st.terror, r: String(op.reason).slice(0, 120), by: op.by || game.user.name }, ...st.log].slice(0, 30);
  }
  await scene.setFlag(SYS, "night", st);
  // Колдун Нострамо: при потемнении сцены получает +1 Тень (не чаще +1 в Раунд от затемнения);
  // при Ярком свете Тени мгновенно сгорают (кроме собственных сил колдуна — keepSorcererId по UUID или ID).
  if (op.light && op.light !== oldLight && scene?.tokens) {
    const order = ["bright", "normal", "dim", "dark"];
    const darker = order.indexOf(op.light) > order.indexOf(oldLight);
    const bright = op.light === "bright";
    const inCombat = !!game.combat?.started;
    const darkRoundKey = inCombat ? `${game.combat.id}:${game.combat.round ?? 0}` : null;
    if (darker || bright) {
      for (const tok of scene.tokens) {
        const a = tok.actor;
        if (!a || !hasElite(a, "Колдун Нострамо")) continue;
        const er = eliteRes(a, "Колдун Нострамо");
        if (!er) continue;
        if (bright) {
          if (op.keepSorcererId && (op.keepSorcererId === a.uuid || op.keepSorcererId === a.id)) continue;
          if (resValue(a, er) > 0) await setRes(a, er, 0);
        } else if (darker) {
          const con = a.getFlag?.(SYS, "nlCon") || {};
          if (darkRoundKey) {
            if (con.lastDarkGain === darkRoundKey) continue;
            await a.setFlag(SYS, "nlCon", { ...con, lastDarkGain: darkRoundKey });
          }
          await setRes(a, er, resValue(a, er) + 1);
        }
      }
    }
  }
  return { before, after: st.terror };
}

// ── Личные флаги ──────────────────────────────────────────────────────────
const DEF_PC = { path: "", origin: "", title: "", sentences: [], trophies: [], vision: null, necroStage: 0 };
export function nlFlags(actor) {
  const f = actor?.getFlag(SYS, "nl") || {};
  return { ...DEF_PC, ...f, sentences: f.sentences || [], trophies: f.trophies || [] };
}
export async function setNl(actor, patch) {
  const cur = nlFlags(actor);
  return actor.setFlag(SYS, "nl", { ...cur, ...patch });
}

// ── Двигатели Элитных Архетипов (гл. VI): ресурс каждой элитки ─────────────
const cb = (a, k) => Number(a?.system?.characteristics?.[k]?.bonus) || 0;
export const ELITE_RES = {
  "Атраментар":       { key: "oath", label: "Очки Клятвы", icon: "fa-shield-halved", max: a => cb(a, "t"), start: 1,
    hint: "Начинает сессию с 1 при наличии Подопечного (макс. T.b). +1 за перехват удара (макс. +1/Раунд) и +1 за убийство Обидчика. До конца сессии." },
  "Повелитель Когтя": { key: "orders", label: "Приказы", icon: "fa-bullhorn", max: a => cb(a, "fel"), combat: true,
    hint: "F.b на бой (полный запас в начале боя). До двух Приказов за Раунд: первый — Свободным действием, второй — Полудействием. Действуют на Астартес в Командном присутствии." },
  "Крылатый Ужас":    { key: "blink", label: "Варп-Рывки в сцене", icon: "fa-bolt", blink: true,
    hint: "Раз в Раунд Полудействием вместо Движения на A.b × 3 м. Первый в сцене бесплатен, дальше тест W+0 (Провал — +1 Порча и смещение на 1d5 м)." },
  "Свежеватель":      { key: "vials", label: "Склянки", icon: "fa-flask-vial", max: a => cb(a, "int"),
    hint: "Прогеноиды Астартес — 2, органы чемпиона или чудовища Inf 30+ — 1 (макс. I.b). Хранятся между сессиями." },
  "Колдун Нострамо":  { key: "shadows", label: "Тени", icon: "fa-moon", max: a => Number(a?.system?.psyker?.rating) || 1, dark: true,
    hint: "+1 в начале Хода во тьме (Пожиратель Света — +2) и +1 при затемнении (не чаще 1/Раунд); на Ярком свету сгорают (кроме своих сил). 1 Тень: +5 к психотесту или −10 к Феноменам." },
  "Контекар":         { key: "devast", label: "Опустошение", icon: "fa-fire", max: a => cb(a, "wp"),
    hint: "+1 за каждый разрушенный значимый объект (Выжженная Земля, не чаще 1/Раунд). До конца сессии." },
  "Отряд Ужаса":      { key: "use", label: "Полезность", icon: "fa-scale-unbalanced", max: () => 10, start: 3,
    hint: "+1 за Приговор, действие Ужаса на 3+ Успеха (1/сцену), голову Inf 40+; −2 за провал приказа/бегство. 0 в конце сессии — казнь." }
};
export const eliteResList = (actor) => actorEliteList(actor)
  .map(name => (ELITE_RES[name] ? { ...ELITE_RES[name], eliteName: name } : null))
  .filter(Boolean);
export function eliteRes(actor, eliteId) {
  const list = eliteResList(actor);
  if (!eliteId) return list[0] || null;
  return list.find(r => r.eliteName === eliteId || r.key === eliteId) || null;
}
export function resValue(actor, r) {
  if (!r) return 0;
  const v = nlFlags(actor).res?.[r.key];
  return v == null ? (r.start ?? 0) : Number(v) || 0;
}
export async function setRes(actor, r, value) {
  if (!r) return;
  const max = r.max ? r.max(actor) : 99;
  const res = { ...(nlFlags(actor).res || {}), [r.key]: Math.max(0, Math.min(max, Math.round(value))) };
  return setNl(actor, { res });
}

/** Открытые Приговоры (гл. IV). */
export const openSentences = (actor) => nlFlags(actor).sentences.filter(s => s.status === "open");

/** Лимит трофеев (T.b, +2 со «Свежёванными Трофеями») и бонус к Intimidate (гл. IV). */
export function trophyStats(actor) {
  const tb = Number(actor?.system?.characteristics?.t?.bonus) || 0;
  const flayed = hasTalent(actor, "Flayed Trophies");
  const hunter = hasTalent(actor, "Head Hunter");
  const limit = tb + (flayed ? 2 : 0) + (hunter ? 2 : 0);
  const cap = (flayed || hunter) ? 15 : 10;
  const list = nlFlags(actor).trophies.slice(0, Math.max(0, limit));
  let intimidate = 0, terror = 0;
  for (const t of list) {
    const inf = Number(t.inf) || 0;
    if (inf >= 30) intimidate += (t.head && hunter) ? 4 : 2;
    if (inf >= 60 || t.famous) terror += 1;
  }
  return { limit, cap, intimidate: Math.min(cap, intimidate), terror: Math.min(2, terror), worn: list.length, total: nlFlags(actor).trophies.length };
}

// ── Помощники ─────────────────────────────────────────────────────────────
/** Мини-markdown книги → HTML (жирный, курсив, списки, абзацы). */
export function md(text) {
  const inline = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*]+)\*/g, "<i>$1</i>").replace(/«/g, "«");
  const out = []; let list = null;
  for (const raw of String(text || "").split("\n")) {
    const l = raw.trim();
    if (!l) { if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; } continue; }
    const m = l.match(/^(?:-|\d+\.)\s+(.*)$/);
    if (m) { (list ||= []).push(`<li>${inline(m[1])}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; }
    out.push(`<p>${inline(l)}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("");
}
/** Персонаж текущего игрока (или выбранный токен у ГМа). */
export function myActor() {
  const tok = canvas?.tokens?.controlled?.[0]?.actor;
  return tok || game.user.character || null;
}
