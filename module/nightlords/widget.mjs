// module/nightlords/widget.mjs
// ════════════════════════════════════════════════════════════════════════
//  Виджет «НОЧЬ» поверх сцены: шкала Ужаса 0–10 с порогами 3/6/9, свет,
//  действия ужаса (тест навыка → пункты Ужаса), траты, журнал. ГМ правит всё,
//  игроки с Повелителем Ночи создают и тратят Ужас через сокет активного ГМа.
// ════════════════════════════════════════════════════════════════════════
import { evalTest, testOpts } from "../helpers/test.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { gi } from "../helpers/gi.mjs";
import { LIGHT, sceneState, terrorTier, nightOp, nlData, nlCulture, myActor, esc, hasTalent, SYS } from "./core.mjs";

const LIGHT_ORDER = ["bright", "normal", "dim", "dark"];

const SKILL = { "Intimidate": "intimidate", "Tech-Use": "techUse", "Interrogate": "interrogate", "Security": "security", "Stealth": "stealth" };
const TIER = [[3, "−10 к Страху, Шоку, Подавлению против Повелителей Ночи"], [6, "Орды: −1d5 Магнитуды в начале Хода · Паника при первой встрече"], [9, "Рядовые бегут/сдаются при Натиске · приказы — тест W−10"]];

/** Виджет скрыт, пока его не открыли кнопкой «Ночь» на левой панели (состояние — на клиенте). */
const isOpen = () => { try { return localStorage.getItem("wh-nl-open") === "1"; } catch (e) { return false; } };
const visible = () => !!canvas?.scene && isOpen();

/** Включена ли визуальная шкала Уровня Страха в настройках мира и клиента DBC. */
export function isFearHudEnabled() {
  try {
    if (game.settings.get(SYS, "enableFearHud") === false) return false;
  } catch { /* по умолчанию включено */ }
  try {
    if (game.settings.get(SYS, "clientShowFearHud") === false) return false;
  } catch { /* по умолчанию включено */ }
  return true;
}

/** Должна ли отображаться шкала Уровня Страха на указанной сцене (чистая проверка для тестов и UI). */
export function shouldShowFearHud(st, enabled = isFearHudEnabled()) {
  if (!enabled || !st) return false;
  if (st.showFear === true) return true;
  if (st.showFear === false) return false;
  return (Number(st.terror) || 0) > 0 || st.light === "dark";
}

/** Открыть/закрыть виджет (force: true — только открыть). */
export function toggleNightWidget(force) {
  const open = force === true ? true : force === false ? false : !isOpen();
  try { localStorage.setItem("wh-nl-open", open ? "1" : "0"); } catch (e) { /* нет хранилища */ }
  refreshNightWidget();
}

function html() {
  const st = sceneState(), tier = terrorTier(), light = LIGHT[st.light] || LIGHT.normal, gm = game.user.isGM;
  const pips = Array.from({ length: 10 }, (_, i) => {
    const n = i + 1, on = n <= st.terror, mark = [3, 6, 9].map(x => x + Number(st.shift || 0)).includes(n);
    return `<i class="${on ? "on" : ""} ${mark ? "mark" : ""}" ${gm ? `data-set="${n}"` : ""}></i>`;
  }).join("");
  const eff = TIER.map(([n, t]) => `<li class="${st.terror >= n + (st.shift || 0) ? "on" : ""}"><b>${n + (st.shift || 0)}+</b>${t}</li>`).join("");
  const lights = Object.values(LIGHT).map(l => `<a class="nlw-light ${l.key === light.key ? "on" : ""}" ${gm ? `data-light="${l.key}"` : ""} data-tooltip="${l.label}">${gi(l.icon)}</a>`).join("");
  const shift = gm ? `<select class="nlw-shift" data-tooltip="Сдвиг порогов: Повелитель Страха −1, Ультрамарины +1 (гл. IV, X)">
      ${[[-1, "2/5/8"], [0, "3/6/9"], [1, "4/7/10"]].map(([v, l]) => `<option value="${v}" ${Number(st.shift || 0) === v ? "selected" : ""}>${l}</option>`).join("")}</select>` : "";
  const log = st.log.slice(0, 4).map(l => `<li><b class="${l.d > 0 ? "up" : l.d < 0 ? "down" : ""}">${l.d > 0 ? `+${l.d}` : l.d < 0 ? `−${-l.d}` : "·"}</b><span>${esc(l.r)}</span><small>${esc(l.by || "")}</small></li>`).join("");
  const fearOn = shouldShowFearHud(st, true);
  return `<div class="nlw-head"><a class="nlw-mark" data-tooltip="Кодекс Ночи — правила Liber Noctis"><img src="systems/warhammer-dbc/assets/elite-icons/elite-nightlords.webp" alt=""/></a><span>НОЧЬ</span><em>${esc(canvas.scene?.name || "")}</em>${gm ? `<a class="nlw-eye ${fearOn ? "on" : ""}" data-act="toggle-fear-hud" data-tooltip="${fearOn ? "Скрыть визуальную шкалу Страха на этой сцене" : "Показать визуальную шкалу Страха игрокам на этой сцене"}"><i class="fa-solid ${fearOn ? "fa-eye" : "fa-eye-slash"}"></i></a>` : ""}<a class="nlw-collapse" data-tooltip="Свернуть">▾</a><a class="nlw-close" data-tooltip="Закрыть (открывается через «Ауспекс мира» → «Ужас / Свет»)">✕</a></div>
    <div class="nlw-body">
      <div class="nlw-dial">
        <div class="nlw-num ${tier.t9 ? "t9" : tier.t6 ? "t6" : tier.t3 ? "t3" : ""}"><b>${st.terror}</b><small>Ужас</small></div>
        <div class="nlw-pips">${pips}</div>
        ${gm ? `<div class="nlw-pm"><a data-d="-1">−</a><a data-d="1">+</a></div>` : ""}
      </div>
      <ul class="nlw-eff">${eff}</ul>
      <div class="nlw-row"><span class="nlw-k">Свет</span><span class="nlw-lights">${lights}</span>${shift}</div>
      <div class="nlw-acts">
        <a class="nlw-btn" data-act="create">${gi("death-skull")}Создать ужас</a>
        <a class="nlw-btn" data-act="spend" ${st.terror ? "" : "disabled"}>${gi("drop")}Потратить</a>
        ${gm ? `<a class="nlw-btn" data-act="reset" data-tooltip="Новая сцена: Ужас 0, действия снова доступны">${gi("cycle")}</a>` : ""}
      </div>
      ${log ? `<ul class="nlw-log">${log}</ul>` : ""}
    </div>`;
}

export function refreshNightWidget() {
  let el = document.getElementById("wh-nl-widget");
  if (!visible()) { el?._endDrag?.(); el?.remove(); return; }
  void ensureStyle("nightlords");
  const fresh = !el;
  if (!el) {
    el = document.createElement("div"); el.id = "wh-nl-widget";
    document.body.appendChild(el);
    try { if (localStorage.getItem("wh-nl-collapsed") === "1") el.classList.add("collapsed"); } catch (e) { /* нет хранилища */ }
  }
  el._endDrag?.();
  el.innerHTML = html();
  if (fresh) place(el);
  wire(el);
}

function place(el) {
  let pos = null;
  try { pos = JSON.parse(localStorage.getItem("wh-nl-pos") || "null"); } catch (e) { /* пусто */ }
  if (pos && Number.isFinite(pos.left)) { el.style.left = `${Math.min(pos.left, innerWidth - 60)}px`; el.style.top = `${Math.min(pos.top, innerHeight - 40)}px`; }
  else { el.style.left = "232px"; el.style.top = "70px"; }
}

function wire(el) {
  const head = el.querySelector(".nlw-head");
  head.onpointerdown = (ev) => {
    if (ev.target.closest(".nlw-collapse, .nlw-close, .nlw-mark, .nlw-eye")) return;
    el._endDrag?.();
    const r = el.getBoundingClientRect();
    const startLeft = r.left, startTop = r.top, startX = ev.clientX, startY = ev.clientY;
    let dx = 0, dy = 0, raf = 0, ended = false;
    const move = (e) => {
      if (!el.isConnected) { up(); return; }
      const left = Math.max(0, Math.min(innerWidth - 60, startLeft + (e.clientX - startX)));
      const top  = Math.max(0, Math.min(innerHeight - 30, startTop + (e.clientY - startY)));
      dx = Math.round(left - startLeft);
      dy = Math.round(top - startTop);
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        if (!el.isConnected) return;
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      });
    };
    function up() {
      if (ended) return;
      ended = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      removeEventListener("blur", up);
      if (el._endDrag === up) el._endDrag = null;
      if (!el.isConnected) return;
      el.style.transform = "";
      const finalLeft = startLeft + dx, finalTop = startTop + dy;
      el.style.left = `${finalLeft}px`; el.style.top = `${finalTop}px`;
      try { localStorage.setItem("wh-nl-pos", JSON.stringify({ left: finalLeft, top: finalTop })); } catch (e) { /* нет хранилища */ }
    }
    el._endDrag = up;
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    addEventListener("blur", up);
  };
  el.querySelector(".nlw-close").onclick = () => toggleNightWidget(false);
  el.querySelector(".nlw-mark").onclick = () => import("./guide.mjs").then(m => m.openNightGuide({ section: "terror", actor: myActor() }));
  el.querySelector(".nlw-collapse").onclick = () => {
    const c = el.classList.toggle("collapsed");
    try { localStorage.setItem("wh-nl-collapsed", c ? "1" : "0"); } catch (e) { /* нет хранилища */ }
  };
  for (const b of el.querySelectorAll("[data-set]")) b.onclick = () => {
    const st = sceneState(), n = Number(b.dataset.set);
    nightOp({ terror: { set: st.terror === n ? n - 1 : n }, reason: "ГМ выставил Ужас" });
  };
  for (const b of el.querySelectorAll(".nlw-pm [data-d]")) b.onclick = () => nightOp({ terror: Number(b.dataset.d), reason: "ГМ" });
  for (const b of el.querySelectorAll("[data-light]")) b.onclick = () => nightOp({ light: b.dataset.light, reason: `Свет: ${LIGHT[b.dataset.light].label}`, logAlways: true });
  el.querySelector(".nlw-shift")?.addEventListener("change", ev => nightOp({ shift: Number(ev.target.value) }));
  for (const b of el.querySelectorAll("[data-act]")) b.onclick = () => {
    if (b.hasAttribute("disabled")) return;
    if (b.dataset.act === "create") openCreateTerror();
    if (b.dataset.act === "spend") openSpendTerror();
    if (b.dataset.act === "reset") nightOp({ terror: { set: 0 }, resetUsed: true, reason: "Новая сцена" });
    if (b.dataset.act === "toggle-fear-hud") {
      const cur = sceneState();
      const nextVis = !shouldShowFearHud(cur, true);
      nightOp({ showFear: nextVis, reason: nextVis ? "Шкала Страха показана" : "Шкала Страха скрыта" });
    }
  };
}

// ── Визуальный HUD «Уровень Страха» поверх сцены (опция DBC + тумблер сцены) ──
function fearTierSummary(st, tier) {
  const sh = Number(st.shift || 0);
  if (tier.t9) return { cls: "t9", short: `Паника ${9 + sh}+`, tip: `Порог ${9 + sh}+: рядовые бегут/сдаются при Натиске, приказы требуют теста W−10.` };
  if (tier.t6) return { cls: "t6", short: `Ужас ${6 + sh}+`, tip: `Порог ${6 + sh}+: Орды теряют 1d5 Магнитуды в начале Хода, Паника при первой встрече.` };
  if (tier.t3) return { cls: "t3", short: `Дрожь ${3 + sh}+`, tip: `Порог ${3 + sh}+: −10 к тестам Страха, Шока и Подавления против Повелителей Ночи.` };
  return { cls: "t0", short: "Покой", tip: `Пороги эффектов Ужаса: ${3 + sh} / ${6 + sh} / ${9 + sh}.` };
}

function fearHudHtml() {
  const st = sceneState();
  const tier = terrorTier();
  const light = LIGHT[st.light] || LIGHT.normal;
  const gm = Boolean(game.user?.isGM);
  const sh = Number(st.shift || 0);
  const sum = fearTierSummary(st, tier);
  const marks = new Set([3 + sh, 6 + sh, 9 + sh]);
  const pips = Array.from({ length: 10 }, (_, i) => {
    const n = i + 1;
    return `<i class="${n <= st.terror ? "on" : ""} ${marks.has(n) ? "mark" : ""}" ${gm ? `data-fh-set="${n}"` : ""}></i>`;
  }).join("");
  return `<div class="wh-fh-inner ${sum.cls} light-${esc(light.key)}">
    <div class="wh-fh-drag" data-tooltip="Уровень Страха сцены (Liber Noctis) — можно перетащить">
      <span class="wh-fh-crest-wrap"><img class="wh-fh-crest" src="systems/warhammer-dbc/assets/elite-icons/elite-nightlords.webp" alt=""/></span>
      <span class="wh-fh-lbl">УРОВЕНЬ СТРАХА</span>
      <span class="wh-fh-counter"><b class="wh-fh-val">${st.terror}</b><small class="wh-fh-max">/10</small></span>
    </div>
    <div class="wh-fh-pips" data-tooltip="${esc(sum.tip)}">${pips}</div>
    ${gm ? `<div class="wh-fh-pm"><button type="button" class="cg-raw" data-fh-d="-1" data-tooltip="Уменьшить Страх">−</button><button type="button" class="cg-raw" data-fh-d="1" data-tooltip="Увеличить Страх">+</button></div>` : ""}
    <button type="button" class="cg-raw wh-fh-light ${light.key === "dark" ? "is-dark" : ""}" ${gm ? `data-fh-light` : "disabled"} data-tooltip="Освещение сцены: ${esc(light.label)}${gm ? " (клик — сменить)" : ""}">${gi(light.icon)}<span>${esc(light.label)}</span></button>
    <span class="wh-fh-tier" data-tooltip="${esc(sum.tip)}">${esc(sum.short)}</span>
    <div class="wh-fh-tools">
      <button type="button" class="cg-raw wh-fh-icon" data-fh-collapse data-tooltip="Свернуть/развернуть"><i class="fa-solid fa-chevron-up"></i></button>
      ${gm ? `<button type="button" class="cg-raw wh-fh-icon" data-fh-hide data-tooltip="Скрыть шкалу Страха на этой сцене"><i class="fa-solid fa-eye-slash"></i></button>` : ""}
    </div>
  </div>`;
}

function placeFearHud(el) {
  let pos = null;
  try { pos = JSON.parse(localStorage.getItem("wh-fear-hud-pos") || "null"); } catch { /* empty */ }
  if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
    el.style.left = `${Math.max(8, Math.min((window.innerWidth || 1280) - 80, pos.left))}px`;
    el.style.top = `${Math.max(8, Math.min((window.innerHeight || 800) - 40, pos.top))}px`;
    el.style.transform = "";
  } else {
    el.style.left = "50%";
    el.style.top = "58px";
    el.style.transform = "translateX(-50%)";
  }
}

function wireFearHud(el) {
  const dragHandle = el.querySelector(".wh-fh-drag");
  if (dragHandle) {
    dragHandle.onpointerdown = (ev) => {
      el._endDrag?.();
      const r = el.getBoundingClientRect();
      const startLeft = r.left, startTop = r.top, startX = ev.clientX, startY = ev.clientY;
      el.style.left = `${startLeft}px`;
      el.style.top = `${startTop}px`;
      el.style.transform = "";
      let dx = 0, dy = 0, raf = 0, ended = false;
      const move = (e) => {
        if (!el.isConnected) { up(); return; }
        const left = Math.max(8, Math.min(innerWidth - 80, startLeft + (e.clientX - startX)));
        const top  = Math.max(8, Math.min(innerHeight - 36, startTop + (e.clientY - startY)));
        dx = Math.round(left - startLeft);
        dy = Math.round(top - startTop);
        if (!raf) raf = requestAnimationFrame(() => {
          raf = 0;
          if (!el.isConnected) return;
          el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        });
      };
      function up() {
        if (ended) return;
        ended = true;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        removeEventListener("pointermove", move);
        removeEventListener("pointerup", up);
        removeEventListener("pointercancel", up);
        removeEventListener("blur", up);
        if (el._endDrag === up) el._endDrag = null;
        if (!el.isConnected) return;
        el.style.transform = "";
        const finalLeft = startLeft + dx, finalTop = startTop + dy;
        el.style.left = `${finalLeft}px`;
        el.style.top = `${finalTop}px`;
        try { localStorage.setItem("wh-fear-hud-pos", JSON.stringify({ left: finalLeft, top: finalTop })); } catch { /* ignore */ }
      }
      el._endDrag = up;
      addEventListener("pointermove", move, { passive: true });
      addEventListener("pointerup", up);
      addEventListener("pointercancel", up);
      addEventListener("blur", up);
    };
  }
  el.querySelector("[data-fh-collapse]")?.addEventListener("click", () => {
    const c = el.classList.toggle("collapsed");
    try { localStorage.setItem("wh-fear-hud-collapsed", c ? "1" : "0"); } catch { /* ignore */ }
  });
  el.querySelector("[data-fh-hide]")?.addEventListener("click", () => {
    nightOp({ showFear: false, reason: "Шкала Страха скрыта" });
  });
  el.querySelectorAll("[data-fh-set]").forEach(pip => pip.addEventListener("click", () => {
    const cur = sceneState();
    const n = Number(pip.dataset.fhSet);
    nightOp({ terror: { set: cur.terror === n ? n - 1 : n }, showFear: true, reason: "ГМ выставил Страх" });
  }));
  el.querySelectorAll("[data-fh-d]").forEach(btn => btn.addEventListener("click", () => {
    nightOp({ terror: Number(btn.dataset.fhD), showFear: true, reason: "ГМ" });
  }));
  el.querySelector("[data-fh-light]")?.addEventListener("click", () => {
    const cur = sceneState();
    const idx = LIGHT_ORDER.indexOf(cur.light);
    const next = LIGHT_ORDER[(idx + 1) % LIGHT_ORDER.length];
    nightOp({ light: next, reason: `Свет: ${LIGHT[next].label}`, logAlways: true });
  });
}

export function refreshFearHud() {
  if (typeof document === "undefined") return;
  let el = document.getElementById("wh-fear-hud");
  const scene = canvas?.scene;
  const show = Boolean(scene) && shouldShowFearHud(sceneState(scene), isFearHudEnabled());
  if (!show) {
    el?._endDrag?.();
    el?.remove();
    return;
  }
  void ensureStyle("nightlords");
  const fresh = !el;
  if (!el) {
    el = document.createElement("div");
    el.id = "wh-fear-hud";
    document.body.appendChild(el);
    try { if (localStorage.getItem("wh-fear-hud-collapsed") === "1") el.classList.add("collapsed"); } catch { /* ignore */ }
  }
  el._endDrag?.();
  el.innerHTML = fearHudHtml();
  if (fresh) placeFearHud(el);
  wireFearHud(el);
}

// ── Создание Ужаса (гл. IV) ───────────────────────────────────────────────
/** «Tech-Use−10 или Security+0» → [{key, label, mod}] */
function parseTest(str) {
  return [...String(str).matchAll(/([A-Z][A-Za-z-]+)\s*([+−-]\d+)/g)].filter(m => SKILL[m[1]])
    .map(m => ({ key: SKILL[m[1]], label: m[1], mod: Number(m[2].replace("−", "-")) }));
}
const isHeraldOnly = (a) => !nlCulture(a) && !!a?.items?.some(i => i.type === "trait" && /^Вестник Ночи/.test(i.name));
const HERALD_ACTIONS = /^(Знак Ночи|Вокс-визг)/i;
const cultureOf = (a, actName = "") => nlCulture(a) || (isHeraldOnly(a) && (!actName || HERALD_ACTIONS.test(actName)));

export async function openCreateTerror(actorArg = null) {
  const NL = await nlData();
  const st = sceneState();
  const actor = actorArg || myActor();
  if (!actor) return ui.notifications.warn("Выберите токен Повелителя Ночи (или назначьте персонажа игроку).");
  const heraldOnly = isHeraldOnly(actor);
  const rows = NL.terror.actions.map((a, i) => {
    const viaTab = /^Приговор/.test(a.name);
    const blockedHerald = heraldOnly && !HERALD_ACTIONS.test(a.name);
    const used = st.used.includes(a.name) || viaTab || blockedHerald, opts = parseTest(a.test);
    return `<label class="nlw-act ${used ? "used" : ""}"><input type="radio" name="nla" value="${i}" ${used ? "disabled" : ""}/>
      <b>${esc(a.name)}</b><span>${esc(a.what)}</span><em>${opts.length ? esc(a.test) : "автоматически"} · <strong>+${a.terror}</strong>${blockedHerald ? " · только для Повелителей Ночи" : viaTab ? " · через вкладку НОЧЬ → Приговоры" : used ? " · уже в этой сцене" : ""}</em></label>`;
  }).join("");
  const sign = actor.items.some(i => i.type === "gear" && /Кровавый Знак/i.test(i.name));
  const content = `<div class="nlw-dlg">
    <p class="nlw-who">${esc(actor.name)}${cultureOf(actor) ? " · «Тактика Террора»: +2 Успеха" : ""}${hasTalent(actor, "Night Haunter's Mark") ? " · Метка Ночного Призрака: вдвое быстрее, 3+ Успеха → ещё +1" : ""}</p>
    <div class="nlw-list">${rows}</div>
    <div class="nlw-row"><label>Доп. модификатор</label><input type="number" name="mod" value="0"/></div>
    ${sign ? `<label class="nlw-chk"><input type="checkbox" name="sign" checked/> Кровавый Знак: +10 к Знаку Ночи</label>` : ""}
    <p class="nlw-hint">Каждый Успех сверх первого через один даёт ещё +1 Ужас. Одно действие — раз за сцену.</p></div>`;
  const res = await foundry.applications.api.DialogV2.prompt({
    window: { title: "Создать ужас — Liber Noctis", icon: "fa-solid fa-skull" }, classes: ["warhammer-dbc"], content, rejectClose: false,
    ok: { label: "Бросок", callback: (ev, btn) => ({ i: btn.form.elements.nla?.value, mod: Number(btn.form.elements.mod.value) || 0, sign: !!btn.form.elements.sign?.checked }) }
  });
  if (!res || res.i == null || res.i === "") return;
  const act = NL.terror.actions[Number(res.i)];
  const opts = parseTest(act.test);
  if (!opts.length) {
    const ok = await nightOp({ terror: act.terror, used: act.name, reason: `${act.name} (${actor.name})` });
    if (!ok) return;
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: card(act, actor, `Автоматически: <b>+${act.terror}</b> Ужаса.`) });
  }
  // Лучший из вариантов теста по навыку персонажа (для нетренированного навыка: Характеристика − 20).
  const SKILL_CHAR = { intimidate: "wp", interrogate: "wp", techUse: "int", security: "int", stealth: "ag" };
  const skillTotal = (o) => {
    const raw = actor.system?.skills?.[o.key]?.total;
    if (raw !== undefined && raw !== null && raw !== "" && typeof raw !== "boolean" && Number.isFinite(Number(raw))) {
      return Number(raw);
    }
    const ck = SKILL_CHAR[o.key];
    return (Number(actor.system?.characteristics?.[ck]?.total) || 0) - 20;
  };
  const pick = opts.map(o => ({ ...o, total: skillTotal(o) + o.mod })).sort((a, b) => b.total - a.total)[0];
  const signMod = res.sign && /Знак Ночи/.test(act.name) ? 10 : 0;
  const charKey = SKILL_CHAR[pick.key];
  const fatPen = evaluateFatiguePenalty(actor, charKey).penalty;
  const target = pick.total + res.mod + signMod + fatPen;
  const roll = await new Roll("1d100").evaluate();
  const t = evalTest(roll.total, target, testOpts(actor, charKey));
  const hasCulture = cultureOf(actor, act.name);
  let gain = 0, deg = t.deg, lightNote = "", opApplied = false;
  if (t.success) {
    if (hasCulture) deg += 2;
    gain = act.terror + Math.floor((deg - 1) / 2) + (deg >= 3 && hasTalent(actor, "Night Haunter's Mark") ? 1 : 0);
    const op = { terror: gain, used: act.name, reason: `${act.name} (${actor.name}): ${deg} Усп.` };
    // «Гасите свет» (гл. IV): успех также делает сцену на шаг темнее!
    if (/Гасите свет/i.test(act.name)) {
      const curL = sceneState().light, nextL = LIGHT_ORDER[Math.min(LIGHT_ORDER.length - 1, LIGHT_ORDER.indexOf(curL) + 1)];
      if (nextL && nextL !== curL) { op.light = nextL; lightNote = `<br>Свет сцены: ${esc(LIGHT[curL]?.label || curL)} → <b>${esc(LIGHT[nextL].label)}</b>.`; }
    }
    const ok = await nightOp(op);
    opApplied = !!ok;
    if (!opApplied) lightNote = "";
  }
  const outcomeHtml = t.success
    ? (opApplied
      ? `<span class="ok">Успех: ${deg} Усп.${hasCulture ? " (с «Тактикой Террора»)" : ""} → <b>+${gain}</b> Ужаса</span>${lightNote}`
      : `<span class="bad">Успех (${deg} Усп.), но Ужас сцены не изменён (нет ГМа или операция отклонена).</span>`)
    : `<span class="bad">Провал: ${t.deg} Пров. — жертвы ничего не заметили</span>`;
  ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll], sound: CONFIG.sounds.dice,
    content: card(act, actor, `${esc(pick.label)} ${pick.mod >= 0 ? "+" : ""}${pick.mod}${res.mod ? ` ${res.mod > 0 ? "+" : ""}${res.mod}` : ""}${signMod ? " +10 (Кровавый Знак)" : ""}${fatPen ? ` ${fatPen} (Усталость)` : ""} → Предел <b>${target}</b>, бросок <b>${roll.total}</b><br>${outcomeHtml}`)
  });
}
function card(act, actor, body) {
  return `<div class="wh-nl-card"><header>${gi("death-skull")}<b>${esc(act.name)}</b></header><div class="body"><i>${esc(act.what)}</i><br>${body}</div></div>`;
}

// ── Трата Ужаса ───────────────────────────────────────────────────────────
export async function openSpendTerror(actorArg = null) {
  const NL = await nlData();
  const actor = actorArg || myActor();
  if (actor && isHeraldOnly(actor)) return ui.notifications.warn("«Вестник Ночи» создаёт Ужас Знаком Ночи и Вокс-визгом, но тратить Ужас могут только Повелители Ночи.");
  const st = sceneState();
  if (!st.terror) return ui.notifications.warn("Ужас сцены равен 0 — тратить нечего.");
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: "Потратить Ужас", icon: "fa-solid fa-droplet" },
    classes: ["warhammer-dbc"],
    content: `<p class="nlw-hint">${esc(NL.terror.spend)}</p>`,
    buttons: [
      { action: "fear", label: "Fear (1) на атаку", icon: "fa-solid fa-ghost" },
      { action: "reroll", label: "Переброс Intimidate", icon: "fa-solid fa-dice" }
    ], rejectClose: false
  });
  if (!choice) return;
  const label = choice === "fear" ? "цель атаки проходит тест Страха как от Fear (1)" : "переброс проваленного теста Intimidate";
  const ok = await nightOp({ terror: -1, reason: `Трата: ${label}${actor ? ` (${actor.name})` : ""}` });
  if (!ok) return;
  const after = (typeof ok === "object" && ok.after != null) ? ok.after : Math.max(0, st.terror - 1);
  ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="wh-nl-card"><header>${gi("drop")}<b>Трата Ужаса</b></header><div class="body">${esc(actor?.name || "Повелитель Ночи")}: ${label}. Ужас сцены: <b>${after}</b>.</div></div>` });
}
