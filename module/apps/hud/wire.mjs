// module/apps/hud/wire.mjs
// Открытие листа с вкладкой и навешивание DOM-обработчиков панели HUD.

import { beginTargeting } from "../../combat/aim.mjs";
import { _reloadWeapon } from "../../combat/reload.mjs";
import { _toggleShield, _rollInnateShield } from "../../combat/shield.mjs";
import { handWeaponIds } from "../../combat/hand-shield.mjs";
import { techMeta } from "../../constants/tech-header.mjs";
import { toggleTechSustain } from "../../sheets/character/tech-rules.mjs";
import { _performDodge, _performParry } from "../../combat/defense.mjs";
import { openEnvironment } from "../environment.mjs";
import {
  engineMax,
  engineOf,
  engineValue,
  peekLoyalEngineCharge,
  setEngineValue,
  sigilliteStartRunes,
  sigilliteTurnGain,
  spendEngine,
  takeLoyalEngineCharge,
  undoSigilliteRuneStrikeStack
} from "../../loyalists/engine.mjs";
import { SYSTEM, PSY_TARGETED, UNARMED_STRIKES, gunMeleeStrike } from "./model.mjs";

let _popWatcherCleanup = null;

/** Снимает фиксацию всплывающей панели оружия и глобальный watcher ухода курсора. */
export function clearPinnedSocketPopup(el) {
  if (_popWatcherCleanup) {
    _popWatcherCleanup();
    _popWatcherCleanup = null;
  }
  if (el?.dataset) delete el.dataset.keepPopSlot;
  el?.querySelectorAll?.(".whx-socket.is-pop-open").forEach(s => s.classList.remove("is-pop-open"));
}

/**
 * Удерживает всплывающую панель оружия открытой после перерисовки HUD (смена хвата/профиля),
 * чтобы игрок мог продолжать выбор или сразу атаковать; закрывает при уводе курсора.
 */
export function pinSocketPopup(el, slot) {
  clearPinnedSocketPopup(el);
  if (!el || (slot !== "main" && slot !== "off")) return;
  const sock = el.querySelector(`.whx-socket.is-${slot}`);
  const pop = sock?.querySelector?.(".whx-sock-pop");
  if (!sock || !pop) return;

  el.dataset.keepPopSlot = slot;
  sock.classList.add("is-pop-open");

  const close = () => clearPinnedSocketPopup(el);
  const inside = (x, y) => {
    const pad = 12;
    const sr = sock.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    const inRect = (r, p = pad) => r.width > 0 && r.height > 0
      && x >= r.left - p && x <= r.right + p
      && y >= r.top - p && y <= r.bottom + p;
    if (inRect(sr) || inRect(pr)) return true;
    // Мостик между верхним краем гнезда и нижним краем всплывающей панели
    if (sr.width > 0 && pr.width > 0) {
      const bLeft = Math.min(sr.left, pr.left) - pad;
      const bRight = Math.max(sr.right, pr.right) + pad;
      const bTop = pr.bottom - 4;
      const bBot = sr.top + 4;
      if (bBot >= bTop && x >= bLeft && x <= bRight && y >= bTop && y <= bBot) return true;
    }
    return false;
  };

  let moveRaf = 0;
  let lastMoveX = 0;
  let lastMoveY = 0;
  const onMove = (ev) => {
    if (!sock.isConnected) { close(); return; }
    if (ev.target?.closest?.(`.whx-socket.is-${slot}`)) return;
    lastMoveX = ev.clientX;
    lastMoveY = ev.clientY;
    if (moveRaf) return;
    moveRaf = requestAnimationFrame(() => {
      moveRaf = 0;
      if (!sock.isConnected || !inside(lastMoveX, lastMoveY)) close();
    });
  };
  const onDown = (ev) => {
    if (!sock.isConnected) { close(); return; }
    if (!ev.target?.closest?.(`.whx-socket.is-${slot}`)) close();
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") close();
  };
  const onLeave = (ev) => {
    if (!inside(ev.clientX, ev.clientY)) close();
  };

  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerdown", onDown, { capture: true, passive: true });
  document.addEventListener("keydown", onKey);
  sock.addEventListener("mouseleave", onLeave);

  _popWatcherCleanup = () => {
    if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerdown", onDown, { capture: true });
    document.removeEventListener("keydown", onKey);
    sock.removeEventListener("mouseleave", onLeave);
  };
}

export function openSheet(actor, tab = "stats") {
  const sheet = actor?.sheet;
  if (!sheet) return;
  if (typeof sheet.activateLegacyTab === "function") {
    if (sheet.rendered) sheet.activateLegacyTab(tab);
    else sheet._legacyTabs = { ...(sheet._legacyTabs || {}), primary: tab };
    sheet.render(true);
    return;
  }
  Promise.resolve(sheet.render(true)).then(() => {
    if (typeof sheet.changeTab === "function") {
      sheet.changeTab(tab, "primary");
      return;
    }
    const root = sheet.element instanceof HTMLElement ? sheet.element : sheet.element?.[0];
    const escTab = typeof CSS?.escape === "function" ? CSS.escape(tab) : String(tab).replace(/["\\]/g, "\\$&");
    const btn = root?.querySelector?.(`[data-tab="${escTab}"]`);
    if (btn) {
      btn.click();
      return;
    }
    sheet._tabs?.[0]?.activate?.(tab);
  }).catch(err => console.warn("warhammer-dbc | openSheet tab activation:", err));
}

export function wire(el, actor) {
  el.querySelector("[data-toggle-hotbar]")?.addEventListener("click", () => {
    document.body.classList.toggle("wh-hotbar-on");
  });
  const bar = el.querySelector(".whx-bar");
  const setDrawer = (next) => {
    if (!bar) return;
    bar.dataset.open = next;
    el.querySelectorAll("[data-drawer]").forEach(x => x.classList.toggle("active", x.dataset.drawer === next));
    try { localStorage.setItem("wh-hud-drawer", next); } catch { /* приватный режим */ }
  };
  el.querySelectorAll("[data-drawer]").forEach(b => b.addEventListener("click", () => {
    const k = b.dataset.drawer;
    setDrawer(bar?.dataset.open === k ? "" : k);
  }));
  el.querySelectorAll("[data-drawer-close]").forEach(b => b.addEventListener("click", (ev) => {
    ev.preventDefault();
    setDrawer("");
  }));
  el.querySelector("[data-env-open]")?.addEventListener("click", () => { if (game.user.isGM) openEnvironment(); });
  if (!actor) return;
  const own = actor.isOwner;

  const handWeapon = (hand) => {
    const ids = handWeaponIds(actor);
    const id = hand === "off" ? ids.offId : ids.mainId;
    return id ? actor.items.get(id) : null;
  };

  const assign = async (id, hand) => {
    const ids = handWeaponIds(actor);
    const removing = (hand === "main" && ids.mainId === id) || (hand === "off" && ids.offId === id);
    if (!removing) {
      const w = actor.items.get(id);
      if (w && !w.system?.equipped) await w.update({ "system.equipped": true });
    }
    let nextMain = ids.mainId || "";
    let nextOff  = ids.offId || "";
    if (hand === "main") {
      nextMain = (ids.mainId === id) ? "" : id;
      if (nextOff === id) nextOff = "";
    } else {
      nextOff = (ids.offId === id) ? "" : id;
      if (nextMain === id) nextMain = "";
    }
    await actor.update({
      ["flags." + SYSTEM + ".hudMainHand"]: nextMain,
      ["flags." + SYSTEM + ".hudOffHand"]: nextOff
    });
  };
  el.querySelectorAll("[data-weapon]").forEach(b => {
    b.addEventListener("click", (ev) => {
      if (ev.target?.closest?.("[data-weapon-hand]")) return;
      ev.preventDefault();
      if (own) assign(b.dataset.weapon, "main");
    });
    b.addEventListener("contextmenu", (ev) => {
      if (ev.target?.closest?.("[data-weapon-hand]")) return;
      ev.preventDefault();
      if (own) assign(b.dataset.weapon, "off");
    });
  });
  el.querySelectorAll("[data-weapon-hand]").forEach(b => {
    b.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (own) assign(b.dataset.weaponId, b.dataset.weaponHand);
    });
  });

  el.querySelectorAll("[data-reload]").forEach(b => b.addEventListener("click", () => {
    const w = handWeapon(b.dataset.reload);
    if (own && w) _reloadWeapon(actor, w);
  }));

  el.querySelectorAll("[data-fire]").forEach(b => b.addEventListener("click", () => {
    const w = handWeapon(b.dataset.fire);
    clearPinnedSocketPopup(el);
    if (!own || !w) return;
    beginTargeting(actor, w, () => actor.sheet._showAttackDialog?.(w));
  }));

  el.querySelectorAll("[data-grip-set]").forEach(b => b.addEventListener("click", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const w = actor.items.get(b.dataset.gripSet);
    if (!own || !w) return;
    const sock = b.closest(".whx-socket");
    const slot = sock?.classList.contains("is-off") ? "off" : (sock?.classList.contains("is-main") ? "main" : "");
    if (slot) pinSocketPopup(el, slot);
    b.closest(".whx-grip-list")?.querySelectorAll("[data-grip-set]").forEach(x => x.classList.toggle("on", x === b));
    await w.setFlag(SYSTEM, "hudGrip", b.dataset.key);
  }));

  el.querySelectorAll("[data-profile-set]").forEach(b => b.addEventListener("click", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const w = actor.items.get(b.dataset.profileSet);
    if (!own || !w) return;
    const sock = b.closest(".whx-socket");
    const slot = sock?.classList.contains("is-off") ? "off" : (sock?.classList.contains("is-main") ? "main" : "");
    if (slot) pinSocketPopup(el, slot);
    b.closest(".whx-sp-opts")?.querySelectorAll("[data-profile-set]").forEach(x => x.classList.toggle("on", x === b));
    await w.setFlag(SYSTEM, "hudProfile", Number(b.dataset.idx));
  }));

  el.querySelectorAll("[data-melee-gun]").forEach(b => b.addEventListener("click", () => {
    const w = actor.items.get(b.dataset.meleeGun);
    clearPinnedSocketPopup(el);
    if (!own || !w) return;
    beginTargeting(actor, w, () => actor.sheet._showAttackDialogNoWeapon?.(gunMeleeStrike(w)), `${w.name} (в упор)`);
  }));

  el.querySelectorAll("[data-unarmed]").forEach(b => b.addEventListener("click", () => {
    if (!own) return;
    const strike = UNARMED_STRIKES[b.dataset.unarmed] || UNARMED_STRIKES.fist;
    beginTargeting(actor, null, () => actor.sheet._showAttackDialogNoWeapon?.(strike), strike.label);
  }));

  el.querySelector("[data-shield]")?.addEventListener("click", () => {
    if (!own) return;
    const shEl = el.querySelector("[data-shield]");
    const id = shEl.dataset.shield;
    const innateKind = shEl.dataset.shieldInnate;
    if (innateKind) { _rollInnateShield(actor, innateKind, id); return; }
    const s = actor.items.get(id);
    if (s) _toggleShield(actor, s);
  });

  el.querySelectorAll("[data-psy]").forEach(b => {
    b.addEventListener("click", () => {
      if (!own) return;
      const p = actor.items.get(b.dataset.psy);
      if (!p) return;
      const manifest = () => actor.sheet._showManifestDialog?.(p);
      const tMode = String(p.system?.targetMode || "").trim();
      const needsTarget = (tMode === "self" || tMode === "weapon")
        ? false
        : (tMode === "enemy" || tMode === "ally" ? true : PSY_TARGETED.has(p.system.powerType));
      if (needsTarget && canvas?.ready) beginTargeting(actor, p, manifest);
      else manifest();
    });
    b.addEventListener("contextmenu", async (ev) => {
      ev.preventDefault();
      if (!own) return;
      const p = actor.items.get(b.dataset.psy);
      if (p?.system?.sustainable) await p.update({ "system.isSustained": !p.system.isSustained, "system.cycleFree": false });
    });
  });

  el.querySelector("[data-dodge]")?.addEventListener("click", () => { if (own) _performDodge(actor); });
  el.querySelector("[data-parry]")?.addEventListener("click", () => { if (own) _performParry(actor); });

  el.querySelector("[data-stance]")?.addEventListener("change", (ev) => {
    if (own) actor.update({ "system.meleeStance": ev.currentTarget.value });
  });

  el.querySelectorAll("[data-tech]").forEach(b => {
    b.addEventListener("click", (ev) => {
      const t = actor.items.get(b.dataset.tech);
      if (own && t) actor.sheet._activateTechMiracle?.(t, { quick: Boolean(ev.shiftKey) });
    });
    b.addEventListener("contextmenu", async (ev) => {
      ev.preventDefault();
      const t = actor.items.get(b.dataset.tech);
      if (own && t && techMeta(t.system).canProcess) {
        await toggleTechSustain(actor, t, !t.system?.sustained);
      }
    });
  });

  el.querySelectorAll("[data-skill-roll]").forEach(b => b.addEventListener("click", () => {
    if (!own) return;
    const d = b.dataset;
    actor.sheet._rollSkill?.(d.label, Number(d.total) || 0, d.char || "ag");
  }));

  el.querySelectorAll("[data-hud-prayer]").forEach(b => b.addEventListener("click", () => {
    const p = actor.items.get(b.dataset.hudPrayer);
    if (own && p) actor.sheet._activateFaithPrayer?.(p);
  }));
  el.querySelectorAll("[data-hud-miracle]").forEach(b => b.addEventListener("click", () => {
    const m = actor.items.get(b.dataset.hudMiracle);
    if (own && m) actor.sheet._activateFaithMiracle?.(m);
  }));
  const hudLengIdOf = (node) => node?.dataset?.hudLengId || node?.closest?.("[data-hud-leng-id]")?.dataset?.hudLengId || null;
  el.querySelectorAll("[data-hud-leng]").forEach(b => {
    b.addEventListener("click", () => {
      if (own) spendEngine(actor, Number(b.dataset.hudLeng), hudLengIdOf(b));
    });
    b.addEventListener("contextmenu", ev => {
      if (!own) return;
      const eng = engineOf(actor, hudLengIdOf(b));
      const sp = eng?.spends?.[Number(b.dataset.hudLeng)];
      if (!sp?.fx?.sigilliteRuneStrike) return;
      ev.preventDefault();
      undoSigilliteRuneStrikeStack(actor);
    });
  });
  el.querySelectorAll("[data-hud-leng-step]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = hudLengIdOf(btn);
      if (own) setEngineValue(actor, engineValue(actor, id) + 1, id);
    });
    btn.addEventListener("contextmenu", ev => {
      if (!own) return;
      ev.preventDefault();
      const id = hudLengIdOf(btn);
      setEngineValue(actor, engineValue(actor, id) - 1, id);
    });
  });
  el.querySelectorAll("[data-hud-leng-gain]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!own) return;
      const eng = engineOf(actor, hudLengIdOf(btn));
      const delta = eng?.start === "sigillite" ? sigilliteTurnGain(actor) : 1;
      setEngineValue(actor, engineValue(actor, eng) + delta, eng);
    });
  });
  el.querySelectorAll("[data-hud-leng-reset]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!own) return;
      const eng = engineOf(actor, hudLengIdOf(btn));
      const val = eng?.start === "sigillite" ? sigilliteStartRunes(actor) : (eng?.reset === "earn" ? 0 : engineMax(actor, eng));
      if (eng?.start === "sigillite" && peekLoyalEngineCharge(actor)?.sigilliteRuneStrike) {
        await takeLoyalEngineCharge(actor, "psy");
      }
      setEngineValue(actor, val, eng);
    });
  });
  el.querySelector("[data-hud-purify]")?.addEventListener("click", () => {
    if (own) import("../../loyalists/corruption.mjs").then(m => m.openPurification(actor));
  });

  el.querySelector("[data-hud-nl='create']")?.addEventListener("click", () => {
    if (own) import("../../nightlords/widget.mjs").then(m => m.openCreateTerror(actor));
  });
  el.querySelector("[data-hud-nl='spend']")?.addEventListener("click", () => {
    if (own) import("../../nightlords/widget.mjs").then(m => m.openSpendTerror(actor));
  });
  el.querySelector("[data-hud-nl='sentence']")?.addEventListener("click", () => {
    if (own) import("../../nightlords/tab.mjs").then(m => m.newSentence(actor));
  });
  el.querySelector("[data-hud-nl='killlight']")?.addEventListener("click", () => {
    if (own) import("../../nightlords/tab.mjs").then(m => m.killTheLight(actor));
  });
  el.querySelector("[data-hud-nl='widget']")?.addEventListener("click", () => {
    import("../../nightlords/widget.mjs").then(m => m.toggleNightWidget());
  });

  el.querySelectorAll("[data-open-sheet]").forEach(b =>
    b.addEventListener("click", () => openSheet(actor, b.dataset.openSheet || "main")));
}
