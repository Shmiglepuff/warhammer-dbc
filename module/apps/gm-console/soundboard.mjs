// module/apps/gm-console/soundboard.mjs
// Гибридный Звуковой Пульт 40k:
//  • 12 встроенных процедурных WebAudio DSP SFX (работают из коробки без внешних mp3!)
//  • Пользовательские аудио-пэды (Foundry AudioHelper) с рассылкой всем клиентам (gmSound)
//  • Авто-музыка боя (combatStart -> боевой плейлист, deleteCombat -> мирный)

import {
  GMC_TPL, esc, normName, setting, makeAppBase, decorateApp, refuse, randomId, ensureGmcTemplates
} from "./util.mjs";
import { setWorldSetting, broadcast } from "./sockets.mjs";
import { getSharedAudioContext } from "../../ui/audio-dsp.mjs";

const BaseApp = makeAppBase();
const AUTO_SETTING = "gmcCombatAutoPlaylist";
const PADS_SETTING = "gmcSoundboardPads";

export const BUILTIN_40K_PADS = Object.freeze([
  { key: "vox",         label: "Вокс-вызов",       icon: "fa-solid fa-walkie-talkie", desc: "Радиопомеха и щелчок канала" },
  { key: "klaxon",      label: "Тревога корабля",  icon: "fa-solid fa-triangle-exclamation", desc: "Двойной корабельный клаксон" },
  { key: "warp_bell",   label: "Колокол Варпа",    icon: "fa-solid fa-bell", desc: "Низкий зловещий удар в пустоте" },
  { key: "cog_relay",   label: "Реле Когитатора",  icon: "fa-solid fa-microchip", desc: "Бинарный импульс данных" },
  { key: "bolter",      label: "Очередь болтера",  icon: "fa-solid fa-crosshairs", desc: "3 тяжёлых импульсных выстрела" },
  { key: "plasma",      label: "Разряд плазмы",    icon: "fa-solid fa-bolt", desc: "Свист катушки и энерговыброс" },
  { key: "bulkhead",    label: "Гермодверь",       icon: "fa-solid fa-door-closed", desc: "Тяжёлый стальной засов" },
  { key: "auspex_fail", label: "Сбой ауспекса",    icon: "fa-solid fa-radiation", desc: "Аварийный писк сенсоров" },
  { key: "psy_pulse",   label: "Пси-резонанс",     icon: "fa-solid fa-eye", desc: "Эфирная волна Имматериума" },
  { key: "explosion",   label: "Взрыв",            icon: "fa-solid fa-explosion", desc: "Низкочастотный грохот" },
  { key: "warhorn",     label: "Боевой горн",      icon: "fa-solid fa-bullhorn", desc: "Низкий металлический зов" },
  { key: "doom_hit",    label: "Удар судьбы",      icon: "fa-solid fa-skull", desc: "Драматический акцент сцены" }
]);

let _noiseBufCache = null;
function getCtx() {
  try { return getSharedAudioContext(); } catch { return null; }
}

function getSharedNoiseBuf(ctx) {
  if (_noiseBufCache && _noiseBufCache.sampleRate === ctx.sampleRate) return _noiseBufCache;
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  _noiseBufCache = buf;
  return buf;
}

function synthNoise(ctx, start, dur, gainVal = 0.25, freq = 900) {
  const src = ctx.createBufferSource();
  src.buffer = getSharedNoiseBuf(ctx);
  src.loop = dur > 0.5;
  const flt = ctx.createBiquadFilter();
  flt.type = "bandpass";
  flt.frequency.setValueAtTime(freq, start);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  src.connect(flt).connect(g).connect(ctx.destination);
  src.start(start);
  src.stop(start + dur + 0.02);
}

function synthTone(ctx, type, f0, f1, start, dur, vol = 0.22) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, start);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
  g.gain.setValueAtTime(0.001, start);
  g.gain.linearRampToValueAtTime(vol, start + Math.min(0.02, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

/** Локальное проигрывание процедурного 40k SFX или пользовательского аудиофайла. */
export function playLocalSfx(payload) {
  if (!payload) return;
  const src = typeof payload === "object" ? payload.src : "";
  const key = typeof payload === "string" ? payload : payload.key;
  if (src) {
    try {
      const AH = globalThis.foundry?.audio?.AudioHelper ?? globalThis.AudioHelper;
      AH?.play?.({ src, volume: Number(payload.vol) || 0.7, autoplay: true, loop: false }, false);
    } catch { /* ignore */ }
    return;
  }
  const ctx = getCtx();
  if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  switch (key) {
    case "vox":
      synthNoise(ctx, t, 0.14, 0.22, 2200);
      synthTone(ctx, "square", 1180, 960, t + 0.05, 0.07, 0.12);
      synthNoise(ctx, t + 0.15, 0.1, 0.18, 1800);
      break;
    case "klaxon":
      synthTone(ctx, "sawtooth", 420, 310, t, 0.42, 0.22);
      synthTone(ctx, "sawtooth", 420, 310, t + 0.52, 0.42, 0.22);
      break;
    case "warp_bell":
      synthTone(ctx, "sine", 110, 98, t, 1.8, 0.3);
      synthTone(ctx, "triangle", 221, 196, t, 1.4, 0.16);
      break;
    case "cog_relay":
      [880, 1320, 990, 1540].forEach((f, i) => synthTone(ctx, "square", f, f, t + i * 0.055, 0.045, 0.1));
      break;
    case "bolter":
      [0, 0.14, 0.28].forEach(d => {
        synthNoise(ctx, t + d, 0.12, 0.34, 480);
        synthTone(ctx, "sawtooth", 160, 42, t + d, 0.11, 0.26);
      });
      break;
    case "plasma":
      synthTone(ctx, "sine", 260, 1800, t, 0.26, 0.18);
      synthNoise(ctx, t + 0.24, 0.28, 0.28, 1400);
      synthTone(ctx, "sawtooth", 900, 90, t + 0.24, 0.26, 0.22);
      break;
    case "bulkhead":
      synthTone(ctx, "triangle", 95, 38, t, 0.45, 0.34);
      synthNoise(ctx, t + 0.02, 0.32, 0.25, 320);
      break;
    case "auspex_fail":
      [0, 0.14, 0.28].forEach(d => synthTone(ctx, "sawtooth", 740, 520, t + d, 0.11, 0.18));
      break;
    case "psy_pulse":
      synthTone(ctx, "sine", 180, 520, t, 0.55, 0.2);
      synthTone(ctx, "sine", 186, 514, t, 0.55, 0.18);
      synthTone(ctx, "triangle", 520, 110, t + 0.55, 0.65, 0.22);
      break;
    case "explosion":
      synthNoise(ctx, t, 0.85, 0.4, 210);
      synthTone(ctx, "sine", 110, 26, t, 0.75, 0.38);
      break;
    case "warhorn":
      synthTone(ctx, "sawtooth", 116, 108, t, 1.25, 0.24);
      synthTone(ctx, "sawtooth", 174, 162, t + 0.04, 1.2, 0.14);
      break;
    case "doom_hit":
    default:
      synthTone(ctx, "sine", 82, 32, t, 1.1, 0.38);
      synthNoise(ctx, t, 0.35, 0.22, 340);
      break;
  }
}

export function broadcastSound(payload) {
  if (!globalThis.game?.user?.isGM) return;
  playLocalSfx(payload);
  broadcast("gmSound", payload);
}

export function playSoundByQuery(query = "") {
  const q = normName(query);
  const custom = setting(PADS_SETTING, { custom: [] })?.custom ?? [];
  const hitC = custom.find(c => normName(c.label).includes(q));
  if (hitC) return broadcastSound({ src: hitC.src, vol: hitC.vol });
  const hitB = BUILTIN_40K_PADS.find(p => normName(p.key).includes(q) || normName(p.label).includes(q)) || BUILTIN_40K_PADS[0];
  return broadcastSound({ key: hitB.key });
}

/* -------------------------------------------------------------------------- */
/*  Авто-музыка боя                                                           */
/* -------------------------------------------------------------------------- */

export function readAutoPlaylistConfig() {
  const raw = setting(AUTO_SETTING, null);
  return {
    enabled: Boolean(raw?.enabled),
    combatPlaylistId: String(raw?.combatPlaylistId || ""),
    calmPlaylistId: String(raw?.calmPlaylistId || "")
  };
}

export async function playMoodPlaylist(playlistId) {
  if (!globalThis.game?.user?.isGM || !playlistId) return;
  const target = globalThis.game.playlists?.get?.(playlistId);
  if (!target) return;
  for (const pl of globalThis.game.playlists ?? []) {
    if (pl.playing && pl.id !== target.id) await pl.stopAll().catch(() => {});
  }
  if (!target.playing) await target.playAll().catch(() => {});
}

let _combatAudioBound = false;
export function registerCombatAudioHooks() {
  if (_combatAudioBound || !globalThis.Hooks?.on) return false;
  _combatAudioBound = true;
  globalThis.Hooks.on("combatStart", () => {
    if (!globalThis.game?.users?.activeGM?.isSelf) return;
    const cfg = readAutoPlaylistConfig();
    if (cfg.enabled && cfg.combatPlaylistId) playMoodPlaylist(cfg.combatPlaylistId);
  });
  globalThis.Hooks.on("deleteCombat", () => {
    if (!globalThis.game?.users?.activeGM?.isSelf) return;
    const cfg = readAutoPlaylistConfig();
    if (cfg.enabled && cfg.calmPlaylistId) playMoodPlaylist(cfg.calmPlaylistId);
  });
  return true;
}

export function openSoundboard() {
  if (!globalThis.game?.user?.isGM) return refuse("Звуковой пульт доступен только ГМу.");
  const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-soundboard") ?? new SoundboardApp();
  app.render({ force: true });
  return app;
}

export class SoundboardApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-soundboard",
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-soundboard"],
    window: { title: "Звуковой Пульт 40k и Авто-музыка", icon: "fa-solid fa-music", resizable: true },
    position: { width: 680, height: 600 },
    actions: {
      playPad: SoundboardApp.#onPlayPad,
      playCustomPad: SoundboardApp.#onPlayCustomPad,
      addCustomPad: SoundboardApp.#onAddCustomPad,
      deleteCustomPad: SoundboardApp.#onDeleteCustomPad,
      saveAutoPlaylist: SoundboardApp.#onSaveAutoPlaylist,
      stopAllMusic: SoundboardApp.#onStopAllMusic
    }
  };

  static PARTS = {
    main: { template: `${GMC_TPL}/soundboard.hbs` }
  };

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/soundboard.hbs`]);
    const auto = readAutoPlaylistConfig();
    const customPads = setting(PADS_SETTING, { custom: [] })?.custom ?? [];
    const playlists = [...(globalThis.game?.playlists ?? [])].map(p => ({
      id: p.id, name: p.name,
      isCombat: p.id === auto.combatPlaylistId,
      isCalm: p.id === auto.calmPlaylistId
    }));
    return { builtinPads: BUILTIN_40K_PADS, customPads, auto, playlists };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    decorateApp(this.element);
  }

  static #onPlayPad(_ev, target) { broadcastSound({ key: target.dataset.key }); }
  static #onPlayCustomPad(_ev, target) { broadcastSound({ src: target.dataset.src, vol: Number(target.dataset.vol) || 0.7 }); }

  static async #onAddCustomPad() {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const data = await DialogV2.prompt({
      window: { title: "Добавить аудио-пэд" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label class="gmc-span2"><span>Название кнопки</span><input type="text" name="label" placeholder="Сирена Улья" autofocus></label>
        <label class="gmc-span2"><span>Путь к аудиофайлу (.ogg/.mp3/.wav)</span><input type="text" name="src" placeholder="sounds/sfx.ogg"></label>
        <label><span>Громкость (0.1–1.0)</span><input type="number" name="vol" value="0.7" min="0.1" max="1" step="0.1"></label>
      </div>`,
      ok: {
        label: "Добавить",
        callback: (_e, btn) => ({ label: btn.form.elements.label.value.trim() || "Звук", src: btn.form.elements.src.value.trim(), vol: Number(btn.form.elements.vol.value) || 0.7 })
      },
      rejectClose: false
    });
    if (!data?.src) return;
    const store = setting(PADS_SETTING, { v: 1, custom: [] });
    const next = { v: 1, custom: [...(store?.custom ?? []), { id: randomId(6), ...data }] };
    await setWorldSetting(PADS_SETTING, next);
    this.render();
  }

  static async #onDeleteCustomPad(_ev, target) {
    const store = setting(PADS_SETTING, { v: 1, custom: [] });
    const next = { v: 1, custom: (store?.custom ?? []).filter(x => x.id !== target.dataset.id) };
    await setWorldSetting(PADS_SETTING, next);
    this.render();
  }

  static async #onSaveAutoPlaylist() {
    const el = this.element;
    const cfg = {
      enabled: Boolean(el?.querySelector("input[name='apEnabled']")?.checked),
      combatPlaylistId: String(el?.querySelector("select[name='apCombat']")?.value || ""),
      calmPlaylistId: String(el?.querySelector("select[name='apCalm']")?.value || "")
    };
    await setWorldSetting(AUTO_SETTING, cfg);
    if (cfg.enabled) registerCombatAudioHooks();
    globalThis.ui?.notifications?.info?.("Настройки авто-музыки боя сохранены.");
  }

  static async #onStopAllMusic() {
    for (const pl of globalThis.game?.playlists ?? []) {
      if (pl.playing) await pl.stopAll().catch(() => {});
    }
    globalThis.ui?.notifications?.info?.("Вся музыка остановлена.");
  }
}
