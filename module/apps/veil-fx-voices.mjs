// module/apps/veil-fx-voices.mjs
// ════════════════════════════════════════════════════════════════════════
//  Режиссёр «Голосов Варпа», шифра Энунции, Когитатора и стерео-звуков (.ogg).
//  Вынесен из veil-overlay.mjs для чистой модульности (< 350 строк).
// ════════════════════════════════════════════════════════════════════════

import {
  VEIL_ASSET_BASE, VEIL_SFX_PATHS, VEIL_PROFILES, VEIL_WHISPERS, VEIL_DIALOGUES,
  VEIL_PERSONAL_TEMPLATES, VEIL_SCRAWLS, VEIL_BREACH_IMPERATIVES,
  COGITATOR_GLITCHES, scrambleEnuncia, pickWhisperZone
} from "./veil-fx-data.mjs";

const rand = (a) => a[Math.floor(Math.random() * a.length)];
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const GOD_BAG = ["undivided", "undivided", "khorne", "nurgle", "tzeentch", "slaanesh"];

/** Определяет чистое имя персонажа текущего игрока или выделенного токена для личного шёпота. */
export function resolvePlayerCharacterName() {
  try {
    const raw = globalThis.game?.user?.character?.name
      || globalThis.canvas?.tokens?.controlled?.[0]?.name
      || "";
    const cleaned = String(raw)
      .replace(/\([^)]*\)/g, "")
      .replace(/\[[^\]]*\]/g, "")
      .trim();
    if (!cleaned || cleaned.length < 2) return "";
    const parts = cleaned.split(/\s+/).filter(Boolean);
    return parts.slice(0, parts[0].length <= 4 && parts.length > 1 ? 2 : 1).join(" ");
  } catch {
    return "";
  }
}

/**
 * Воспроизведение мастеринговых кинематографичных стерео-хоррор эффектов (.ogg)
 * на комфортной атмосферной громкости (не перекрикивает голосовой чат).
 */
let _lastWhisperSfxAt = 0;
export function playVeilAudio(kind = "breach") {
  try {
    const rel = VEIL_SFX_PATHS[kind];
    if (!rel) return;
    if (kind === "whisper") {
      const now = Date.now();
      if (now - _lastWhisperSfxAt < 22000) return;
      _lastWhisperSfxAt = now;
    }
    let vol = 0.5;
    try {
      const fv = globalThis.game?.settings?.get?.("core", "globalInterfaceVolume");
      if (Number.isFinite(Number(fv))) vol = Number(fv);
    } catch { /* fallback */ }
    if (vol <= 0.01) return;

    const gainScale = kind === "whisper" ? 0.14 : (kind === "screamer" ? 0.20 : 0.24);
    const cap = kind === "whisper" ? 0.18 : (kind === "screamer" ? 0.24 : 0.28);
    const volume = Math.min(cap, Math.max(0.02, vol * gainScale));
    const src = `${VEIL_ASSET_BASE}${rel}`;

    const AudioHelperCls = globalThis.foundry?.audio?.AudioHelper || globalThis.AudioHelper;
    if (AudioHelperCls?.play) {
      AudioHelperCls.play({ src, volume, autoplay: true, loop: false }, false);
      return;
    }
    if (typeof Audio !== "undefined") {
      const a = new Audio(src);
      a.volume = volume;
      a.play?.().catch(() => {});
    }
  } catch { /* audio disabled or blocked */ }
}

/** Выбирает элемент из пула по принципу перемешанной колоды (анти-повтор). */
export function pickFresh(bags, bagKey, pool) {
  if (!pool?.length) return null;
  if (pool.length === 1) return pool[0];
  let bag = bags.get(bagKey);
  if (!bag || !bag.length) {
    bag = pool.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    bags.set(bagKey, bag);
  }
  return pool[bag.pop()];
}

/** Рендерит одну живую строку голоса в голове с расшифровкой Энунции и индивидуальным шрифтом Бога. */
export function spawnVoiceLine(host, { text, godKey, variant = "whisper", x, y, align = "left", dur = 6.2, tilt = null, scale = 1, force = false } = {}) {
  const doc = globalThis.document;
  if (!doc || !host.layer || host.mode !== "full" || !text) return null;
  const maxV = force ? 10 : (host.tier === "infernal" ? 5 : 3);
  if (host._activeVoices.size >= maxV) return null;

  const prof = VEIL_PROFILES[godKey] || VEIL_PROFILES.undivided;
  const glyphs = prof.cipherGlyphs || "";
  const styleKey = prof.voiceStyle || "scrawl";
  const angle = tilt !== null ? tilt : ((Math.random() - 0.5) * (variant === "imperative" ? 2.2 : 5.4));

  const el = doc.createElement("span");
  el.className = ["wh-veil-whisper", `vs-${styleKey}`, `vv-${variant}`, `align-${align}`].join(" ");
  el.style.left = `${x.toFixed(2)}vw`;
  el.style.top = `${y.toFixed(2)}vh`;
  el.style.setProperty("--vw-col", rgba(prof.primary, variant === "imperative" ? 0.96 : 0.90));
  el.style.setProperty("--vw-sec", rgba(prof.secondary, 0.86));
  el.style.setProperty("--vw-glow", rgba(prof.primary, 0.55));
  el.style.setProperty("--vw-rot", `${angle.toFixed(2)}deg`);
  el.style.setProperty("--vw-scale", String(scale));
  el.style.animationDuration = `${dur.toFixed(2)}s`;
  el.textContent = glyphs ? scrambleEnuncia(text, glyphs, 0) : text;
  host.layer.appendChild(el);

  const rec = {
    el, text, glyphs, variant,
    px: (x / 100) * (host._w || 1280),
    py: (y / 100) * (host._h || 720),
    shattered: false,
    cipherId: 0
  };

  if (glyphs) {
    const startTs = performance.now();
    const decodeMs = variant === "imperative" ? 420 : (variant === "cacophony" ? 480 : 760);
    const totalMs = dur * 1000;
    const chars = [...text];
    const gArr = [...glyphs];
    const lockAt = chars.map(() => 0.12 + Math.random() * 0.88);
    let nextSlipAt = decodeMs + 600 + Math.random() * 900;

    rec.cipherId = host._interval(() => {
      if (rec.shattered || !el.isConnected) {
        host._clearInterval(rec.cipherId);
        return;
      }
      const elapsed = performance.now() - startTs;
      if (elapsed < decodeMs) {
        const p = elapsed / decodeMs;
        el.textContent = chars.map((ch, i) => {
          if (" ….,—!?:".includes(ch)) return ch;
          return p >= lockAt[i] ? ch : gArr[Math.floor(Math.random() * gArr.length)];
        }).join("");
      } else if (elapsed > totalMs - 520) {
        const pBack = Math.max(0, (totalMs - elapsed) / 520);
        el.textContent = scrambleEnuncia(text, glyphs, pBack * 0.85);
      } else if (elapsed >= nextSlipAt) {
        const glitchCount = styleKey === "glitch" ? 3 : 1;
        const out = [...chars];
        for (let k = 0; k < glitchCount; k++) {
          const idx = Math.floor(Math.random() * out.length);
          if (!" ….,—!?:".includes(out[idx])) out[idx] = gArr[Math.floor(Math.random() * gArr.length)];
        }
        el.textContent = out.join("");
        host._timeout(() => {
          if (!rec.shattered && el.isConnected) el.textContent = text;
        }, 95);
        nextSlipAt = elapsed + (styleKey === "glitch" ? 340 : 720) + Math.random() * 750;
      } else if (el.textContent !== text) {
        el.textContent = text;
      }
    }, 55);
  }

  host._activeVoices.add(rec);
  host._timeout(() => {
    if (!rec.shattered) {
      host._clearInterval(rec.cipherId);
      el.remove();
      host._activeVoices.delete(rec);
    }
  }, dur * 1000 + 120);
  return rec;
}

/** При приближении курсора голос ломается обратно в шифр Энунции и сгорает в пепел. */
export function shatterVoice(host, item) {
  if (item.shattered) return;
  item.shattered = true;
  host._clearInterval(item.cipherId);
  if (item.glyphs) item.el.textContent = scrambleEnuncia(item.text, item.glyphs, 0);
  item.el.classList.add("is-shatter");
  const rect = item.el.getBoundingClientRect?.();
  const cx = rect ? rect.left + rect.width * 0.5 : item.px;
  const cy = rect ? rect.top + rect.height * 0.5 : item.py;
  const spread = rect ? Math.max(40, rect.width * 0.42) : 70;
  for (let i = 0; i < 14; i++) {
    host._dust.push({
      x: cx + (Math.random() - 0.5) * spread * 1.2,
      y: cy + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 38,
      vy: -(14 + Math.random() * 38),
      size: 2.0 + Math.random() * 3.0,
      age: 0,
      life: 0.75 + Math.random() * 0.6,
      alt: i % 3 === 0
    });
  }
  host._timeout(() => {
    item.el.remove();
    host._activeVoices.delete(item);
  }, 380);
}

/** Режиссёр событий голосов: одиночный шёпот, перекличка, личное имя или царапины безумия. */
export function directVoiceEvent(host) {
  if (!host.layer || host.mode !== "full") return;
  if (host.tier === "sacred" || host.tier === "dense") {
    const z = pickWhisperZone();
    spawnVoiceLine(host, {
      text: pickFresh(host._bags, "wh:sacred", VEIL_WHISPERS.sacred),
      godKey: "sacred", variant: "sacred", x: z.x, y: z.y, align: z.align, dur: 6.4, tilt: 0
    });
    return;
  }

  const godKey = host.god || rand(GOD_BAG);
  const roll = Math.random();
  const charName = resolvePlayerCharacterName();

  if (charName && host.level >= 3 && roll < 0.22) {
    const tpl = pickFresh(host._bags, `per:${godKey}`, VEIL_PERSONAL_TEMPLATES[godKey] || VEIL_PERSONAL_TEMPLATES.undivided);
    const z = pickWhisperZone();
    if (host.level >= 4) playVeilAudio("whisper");
    spawnVoiceLine(host, {
      text: tpl.replaceAll("{NAME}", charName),
      godKey, variant: "personal", x: z.x, y: z.y, align: z.align, dur: 6.8, scale: 1.08
    });
    return;
  }

  if (host.level >= 3 && roll < 0.54) {
    const seq = pickFresh(host._bags, `dlg:${godKey}`, VEIL_DIALOGUES[godKey] || VEIL_DIALOGUES.undivided);
    if (host.level >= 4) playVeilAudio("whisper");
    const startSide = Math.random() < 0.5 ? "left" : "right";
    seq.forEach((line, idx) => {
      const side = idx % 2 === 0 ? startSide : (startSide === "left" ? "right" : "left");
      const z = pickWhisperZone(Math.random, side);
      const isFinalShout = idx === seq.length - 1 && line === line.toUpperCase();
      host._timeout(() => {
        spawnVoiceLine(host, {
          text: line, godKey,
          variant: isFinalShout ? "retort" : (idx === 0 ? "whisper" : "reply"),
          x: z.x, y: z.y, align: z.align, dur: 5.4 + idx * 0.4, scale: isFinalShout ? 1.16 : 1
        });
      }, idx * 1250);
    });
    return;
  }

  if (host.level >= 4 && roll < 0.76) {
    const seq = pickFresh(host._bags, `scr:${godKey}`, VEIL_SCRAWLS[godKey] || VEIL_SCRAWLS.undivided);
    const side = Math.random() < 0.5 ? "left" : "right";
    const baseX = side === "left" ? (10 + Math.random() * 6) : (73 + Math.random() * 3);
    const baseY = 34 + Math.random() * 14;
    seq.forEach((line, idx) => {
      host._timeout(() => {
        spawnVoiceLine(host, {
          text: line, godKey,
          variant: idx === seq.length - 1 ? "retort" : "scrawl",
          x: baseX + (side === "left" ? idx * 1.8 : -idx * 1.8),
          y: baseY + idx * 5.2, align: side,
          dur: 4.8 + idx * 0.25,
          tilt: (idx % 2 === 0 ? -1 : 1) * (1.8 + idx * 1.1),
          scale: 0.92 + idx * 0.14, force: true
        });
      }, idx * 420);
    });
    return;
  }

  const z = pickWhisperZone();
  spawnVoiceLine(host, {
    text: pickFresh(host._bags, `wh:${godKey}`, VEIL_WHISPERS[godKey] || VEIL_WHISPERS.undivided),
    godKey, variant: "whisper", x: z.x, y: z.y, align: z.align, dur: 6.2 + Math.random() * 2.2
  });
}

/** Какофония 6 голосов при «Волне прорыва» (крупный императив + личное имя + эхо по периферии). */
export function spawnBreachChorus(host, effGod) {
  const impPool = VEIL_BREACH_IMPERATIVES[effGod] || VEIL_BREACH_IMPERATIVES.undivided;
  host._timeout(() => {
    spawnVoiceLine(host, {
      text: pickFresh(host._bags, `imp:${effGod}`, impPool),
      godKey: effGod, variant: "imperative", x: 50, y: 16, align: "center", dur: 2.9, force: true
    });
  }, 240);

  const whispers = VEIL_WHISPERS[effGod] || VEIL_WHISPERS.undivided;
  const charName = resolvePlayerCharacterName();
  const personalPool = VEIL_PERSONAL_TEMPLATES[effGod] || VEIL_PERSONAL_TEMPLATES.undivided;
  const slots = [
    { x: 11, y: 34, align: "left" },
    { x: 75, y: 26, align: "right" },
    { x: 14, y: 56, align: "left" },
    { x: 74, y: 50, align: "right" },
    { x: 72, y: 65, align: "right" }
  ];
  slots.forEach((slot, idx) => {
    host._timeout(() => {
      const line = (idx === 1 && charName)
        ? pickFresh(host._bags, `per:${effGod}`, personalPool).replaceAll("{NAME}", charName)
        : pickFresh(host._bags, `wh:${effGod}`, whispers);
      spawnVoiceLine(host, {
        text: line, godKey: effGod,
        variant: idx % 2 === 0 ? "cacophony" : "whisper",
        x: slot.x + (Math.random() - 0.5) * 4,
        y: slot.y + (Math.random() - 0.5) * 5,
        align: slot.align, dur: 2.6 + Math.random() * 1.1, force: true
      });
    }, 320 + idx * 135);
  });
}

/** Сбой телеметрии Когитатора ровно под компасом сектора. */
export function spawnCogitatorGlitch(host, overrideCorrupt = "", godOverride = "") {
  const doc = globalThis.document;
  if (!doc || !host.layer || host.mode !== "full" || host._cogActive) return;
  const godKey = godOverride || host.god || rand(GOD_BAG);
  const prof = VEIL_PROFILES[godKey] || VEIL_PROFILES.undivided;
  const pool = COGITATOR_GLITCHES[godKey] || COGITATOR_GLITCHES.undivided;
  const item = pickFresh(host._bags, `cog:${godKey}`, pool);
  const corruptLine = overrideCorrupt || item.corrupt;
  host._cogActive = true;

  const el = doc.createElement("div");
  el.className = "wh-veil-cog";
  el.style.setProperty("--vc-col", rgba(prof.primary, 0.92));
  el.innerHTML = `<span class="wh-vc-dot"></span><span class="wh-vc-txt">${item.pre}</span>`;
  host.layer.appendChild(el);
  const txt = el.querySelector(".wh-vc-txt");

  host._timeout(() => {
    if (!el.isConnected) return;
    el.classList.add("is-corrupt");
    if (txt) txt.textContent = corruptLine;
  }, 760);
  host._timeout(() => {
    if (!el.isConnected) return;
    el.classList.remove("is-corrupt");
    el.classList.add("is-recover");
    if (txt) txt.textContent = item.post;
  }, 2550);
  host._timeout(() => {
    el.remove();
    host._cogActive = false;
  }, 3550);
}
