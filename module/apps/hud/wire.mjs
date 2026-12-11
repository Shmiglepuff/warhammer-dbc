// module/apps/hud/wire.mjs
// Открытие листа с вкладкой и навешивание DOM-обработчиков панели HUD.

import { beginTargeting } from "../../combat/aim.mjs";
import { _reloadWeapon } from "../../combat/reload.mjs";
import { _toggleShield } from "../../combat/shield.mjs";
import { handWeaponIds } from "../../combat/hand-shield.mjs";
import { techMeta } from "../../constants/tech-header.mjs";
import { toggleTechSustain } from "../../sheets/character/tech-rules.mjs";
import { _performDodge, _performParry } from "../../combat/defense.mjs";
import { openEnvironment } from "../environment.mjs";
import { spendEngine } from "../../loyalists/engine.mjs";
import { SYSTEM, PSY_TARGETED, UNARMED_STRIKES, gunMeleeStrike } from "./model.mjs";

export function openSheet(actor, tab = "main") {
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
    const upd = {};
    if (hand === "main") {
      upd["flags." + SYSTEM + ".hudMainHand"] = (ids.mainId === id) ? "" : id;
      if (ids.offId === id) upd["flags." + SYSTEM + ".hudOffHand"] = "";
    } else {
      upd["flags." + SYSTEM + ".hudOffHand"] = (ids.offId === id) ? "" : id;
      if (ids.mainId === id) upd["flags." + SYSTEM + ".hudMainHand"] = "";
    }
    await actor.update(upd);
  };
  el.querySelectorAll("[data-weapon]").forEach(b => {
    b.addEventListener("click", (ev) => { ev.preventDefault(); if (own) assign(b.dataset.weapon, "main"); });
    b.addEventListener("contextmenu", (ev) => { ev.preventDefault(); if (own) assign(b.dataset.weapon, "off"); });
  });

  el.querySelectorAll("[data-reload]").forEach(b => b.addEventListener("click", () => {
    const w = handWeapon(b.dataset.reload);
    if (own && w) _reloadWeapon(actor, w);
  }));

  el.querySelectorAll("[data-fire]").forEach(b => b.addEventListener("click", () => {
    const w = handWeapon(b.dataset.fire);
    if (!own || !w) return;
    beginTargeting(actor, w, () => actor.sheet._showAttackDialog?.(w));
  }));

  el.querySelectorAll("[data-grip-set]").forEach(b => b.addEventListener("click", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const w = actor.items.get(b.dataset.gripSet);
    if (!own || !w) return;
    b.closest(".whx-grip-list")?.querySelectorAll("[data-grip-set]").forEach(x => x.classList.toggle("on", x === b));
    await w.setFlag(SYSTEM, "hudGrip", b.dataset.key);
  }));

  el.querySelectorAll("[data-profile-set]").forEach(b => b.addEventListener("click", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const w = actor.items.get(b.dataset.profileSet);
    if (!own || !w) return;
    b.closest(".whx-sp-opts")?.querySelectorAll("[data-profile-set]").forEach(x => x.classList.toggle("on", x === b));
    await w.setFlag(SYSTEM, "hudProfile", Number(b.dataset.idx));
  }));

  el.querySelectorAll("[data-melee-gun]").forEach(b => b.addEventListener("click", () => {
    const w = actor.items.get(b.dataset.meleeGun);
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
    const id = el.querySelector("[data-shield]").dataset.shield;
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
  el.querySelectorAll("[data-hud-leng]").forEach(b => b.addEventListener("click", () => {
    if (own) spendEngine(actor, Number(b.dataset.hudLeng));
  }));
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
