// module/apps/sector/system3d/export-handout.mjs
// Экспорт карты звёздной системы (3D WebGL2 Гололит И 2D Классический SVG-фоллбек)
// в высокодетализированный PNG с имперским картографическим картушем и созданием хендаута в Журнале.

import { STAR_CLASSES, STAR_CONFIGS, BODY_TYPES } from "../../../constants/star-system.mjs";
import { normalizeRiftPath, sampleRiftSpline, resolveRiftPalette } from "../../../constants/star-system-extended.mjs";
import { resolveZoneColors, systemZoneAnchor } from "../../../constants/system-zones.mjs";
import { esc } from "../../../helpers/html.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import { D, activeAtlasName } from "../state-storage.mjs";
import { fleetList } from "../../sector-fleet.mjs";
import { layoutSystem } from "../system-layout.mjs";
import { CX, CY, STAR_TINT, masked, hashStr } from "../system-look.mjs";
import { hexToRgba, resolveVisualPalette } from "../holo-visual.mjs";

const FONT_MONO = '"IBM Plex Mono", ui-monospace, monospace';
const FONT_TITLE = '"WH Oswald", "IBM Plex Sans", system-ui, sans-serif';

const CYR_MAP = Object.freeze({
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
});

let _captureProvider = null;

function safeActiveAtlasName() {
  try { return globalThis.game?.settings ? activeAtlasName() : ""; } catch { return ""; }
}

/** Регистрирует провайдер мгновенного захвата активного 3D WebGL2-оррерия (без циклических импортов). */
export function registerSystem3DCaptureProvider(providerFn) {
  _captureProvider = typeof providerFn === "function" ? providerFn : null;
}

/** Возвращает текущий снимок источника захвата 3D-оррерия для указанной системы. */
export function getRegisteredSystem3DCapture(actorId = "") {
  if (typeof _captureProvider !== "function") return null;
  try {
    const cap = _captureProvider();
    if (!cap || (actorId && cap.actorId && cap.actorId !== actorId)) return null;
    return cap;
  } catch {
    return null;
  }
}

/** Преобразует имя звёздной системы в безопасное имя файла `system-<slug>.png`. */
export function slugifySystemFileName(rawName) {
  const lowered = String(rawName || "").trim().toLowerCase();
  let translit = "";
  for (let i = 0; i < lowered.length; i++) {
    const ch = lowered[i];
    translit += CYR_MAP[ch] !== undefined ? CYR_MAP[ch] : ch;
  }
  const slug = translit
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `system-${slug || "star-chart"}.png`;
}

function sanitizeImageSrc(src) {
  const s = String(src || "").trim();
  if (!s) return "";
  if (/^data:image\/(?:png|webp|jpeg);base64,[a-z0-9+/=]+$/i.test(s)) return s;
  if (/^(?:javascript|vbscript|data):/i.test(s)) return "";
  return s;
}

function itemsOf(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

/**
 * Собирает структурированные картографические метаданные для картуша, легенды и хендаута
 * с локализацией класса и конфигурации звезды через `STAR_CLASSES` и `STAR_CONFIGS`.
 */
export function collectSystemCartoucheMeta(actor, {
  isGM = true,
  sectorName = "",
  ships = []
} = {}) {
  const sys = actor?.system || {};
  const systemName = String(actor?.name || "Безымянная система").trim() || "Безымянная система";
  const allBodies = itemsOf(actor).filter(i => i?.type === "celestialBody");
  const stars = allBodies.filter(b => b.system?.bodyType === "star");
  const primaryStar = stars.find(s => !Number(s.system?.starGroup)) || stars[0] || null;

  const starClassKey = String(primaryStar?.system?.starClass || "");
  const starClassLabel = primaryStar
    ? (STAR_CLASSES[starClassKey] || "Звезда")
    : "Без светила (глубокая пустота)";

  const rawCfg = String(sys.starConfig || "").trim();
  let starConfigLabel = "";
  if (rawCfg && STAR_CONFIGS[rawCfg]) starConfigLabel = STAR_CONFIGS[rawCfg];
  else if (rawCfg) starConfigLabel = rawCfg;
  else if (stars.length === 0) starConfigLabel = STAR_CONFIGS.starless;
  else if (stars.length === 1) starConfigLabel = STAR_CONFIGS.single;
  else if (stars.length === 2) starConfigLabel = STAR_CONFIGS.closeBinary;
  else starConfigLabel = STAR_CONFIGS.trinary;

  const starSummary = stars.length > 0
    ? `${starClassLabel} · ${starConfigLabel}`
    : starConfigLabel;

  const sectorBase = String(sys.sector || sectorName || "").trim() || "Имперский сектор";
  const regionPart = String(sys.region || "").trim();
  const sectorSubtitle = (regionPart && regionPart.toLowerCase() !== sectorBase.toLowerCase())
    ? `${sectorBase} · ${regionPart}`
    : sectorBase;

  const counts = {
    stars: stars.length,
    planets: 0,
    gasGiants: 0,
    moons: 0,
    stations: 0,
    belts: 0,
    rifts: 0,
    graveyards: 0,
    anomalies: 0,
    zones: 0,
    ships: Array.isArray(ships) ? ships.length : 0
  };

  const keyBodies = [];
  const hazards = [];

  for (const b of allBodies) {
    const bt = String(b.system?.bodyType || "");
    if (bt === "star") continue;
    const isMasked = masked(b, isGM);
    if (bt === "planet" || bt === "planetoid") counts.planets++;
    else if (bt === "gasGiant") counts.gasGiants++;
    else if (bt === "moon") counts.moons++;
    else if (bt === "station") counts.stations++;
    else if (bt === "asteroidBelt") counts.belts++;
    else if (bt === "warpRift") counts.rifts++;
    else if (bt === "shipGraveyard") counts.graveyards++;
    else if (bt === "anomaly" || bt === "radiationField" || bt === "gravityRiptide" || bt === "dustCloud") counts.anomalies++;

    const displayName = isMasked ? "Неопознанный сигнал" : String(b.name || BODY_TYPES[bt]?.label || "Объект");
    const typeLabel = isMasked ? "Сигнал" : (BODY_TYPES[bt]?.label || bt);
    if (["planet", "gasGiant", "station"].includes(bt) && keyBodies.length < 6) {
      keyBodies.push({ id: b.id, name: displayName, type: bt, typeLabel, masked: isMasked });
    }
    if (["warpRift", "shipGraveyard", "asteroidBelt", "anomaly"].includes(bt) && hazards.length < 5) {
      hazards.push({ id: b.id, name: displayName, type: bt, typeLabel });
    }
  }

  const rawZones = Array.isArray(sys.systemZones) ? sys.systemZones : [];
  for (const z of rawZones) {
    if (!z || (!isGM && z.hidden)) continue;
    counts.zones++;
    if (hazards.length < 5) {
      hazards.push({ id: z.id || "", name: String(z.name || "Зона"), type: "zone", typeLabel: "Пространственная зона" });
    }
  }

  const h = hashStr(String(actor?.id || systemName));
  const plateCode = `CART-${String(1000 + (h % 9000))}-${"ABCDEFGHKMNPRSTV"[h % 16]}`;

  return {
    systemName,
    sectorSubtitle,
    starClassKey,
    starClassLabel,
    starConfigLabel,
    starSummary,
    counts,
    keyBodies,
    hazards,
    plateCode
  };
}

/** Строит полностью экранированный HTML страницы хендаута для Журнала Foundry. */
export function buildHandoutJournalPageHtml(meta, imageSrc = "") {
  const safeSrc = sanitizeImageSrc(imageSrc);
  const c = meta?.counts || {};
  const statBits = [
    c.planets ? `Планеты: ${c.planets}` : "",
    c.gasGiants ? `Гиганты: ${c.gasGiants}` : "",
    c.stations ? `Станции: ${c.stations}` : "",
    c.belts ? `Пояса: ${c.belts}` : "",
    c.rifts ? `Варп-разломы: ${c.rifts}` : "",
    c.graveyards ? `Поля остовов: ${c.graveyards}` : "",
    c.zones ? `Зоны: ${c.zones}` : ""
  ].filter(Boolean);
  const bodiesLi = (meta?.keyBodies || [])
    .map(b => `<li><b>${esc(b.name)}</b> — ${esc(b.typeLabel)}</li>`)
    .join("");
  const hazardsLi = (meta?.hazards || [])
    .map(hz => `<li><b>${esc(hz.name)}</b> — ${esc(hz.typeLabel)}</li>`)
    .join("");

  return `<section class="wh-sys-handout">
  <header>
    <h2>${esc(meta?.systemName || "Звёздная система")}</h2>
    <p><em>${esc(meta?.sectorSubtitle || "")}</em> · <b>${esc(meta?.starSummary || "")}</b> · <code>${esc(meta?.plateCode || "")}</code></p>
  </header>
  ${safeSrc ? `<figure style="margin:8px 0"><img src="${esc(safeSrc)}" alt="${esc(meta?.systemName || "Карта системы")}" style="width:100%;height:auto;border:1px solid #8a6c34;display:block"/></figure>` : ""}
  ${statBits.length ? `<p><b>Сводка астрографии:</b> ${esc(statBits.join(" · "))}</p>` : ""}
  ${bodiesLi ? `<h3>Ключевые небесные тела</h3><ul>${bodiesLi}</ul>` : ""}
  ${hazardsLi ? `<h3>Навигационные опасности и зоны</h3><ul>${hazardsLi}</ul>` : ""}
</section>`;
}

/** Строит HTML-разметку компактного диалога выбора способа экспорта карты системы. */
export function buildExportChoiceDialogHtml(meta, { is3D = true, isGM = false } = {}) {
  const c = meta?.counts || {};
  const modeTag = is3D ? "3D Гололит (WebGL2)" : "2D Классическая схема";
  return `<div class="sx-dlg">
    <div style="padding:8px 10px;border:1px solid rgba(204,168,94,0.45);background:rgba(10,14,22,0.88)">
      <div style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#c9a65a">${esc(meta?.plateCode || "")} · ${esc(modeTag)}</div>
      <div style="font-size:15px;font-weight:700;color:#f6e8c8;margin-top:2px">${esc(meta?.systemName || "Система")}</div>
      <div style="font-size:11.5px;color:#c6bda6;margin-top:2px">${esc(meta?.sectorSubtitle || "")} · ${esc(meta?.starSummary || "")}</div>
      <div style="font-size:11px;color:#9ea6b8;margin-top:5px">Планет: ${Number(c.planets) || 0} · Гигантов: ${Number(c.gasGiants) || 0} · Разломов: ${Number(c.rifts) || 0} · Остовов: ${Number(c.graveyards) || 0}</div>
    </div>
    <p class="sx-dlg-hint">Изображение оформляется в высоком разрешении с имперским картушем, шкалой пеленгов Точки Мандевилля и легендой системы.${isGM ? " Хендаут в Журнале создаётся с правами «Наблюдатель» для игроков." : ""}</p>
  </div>`;
}

// ═══════════════════════════════════════════════════════════════════════════
//  Отрисовка карты (3D WebGL2 или 2D Fallback) и имперского картуша на Canvas
// ═══════════════════════════════════════════════════════════════════════════

function drawAspectFitImage(ctx, img, x, y, w, h) {
  const sw = img.width || img.naturalWidth || 1;
  const sh = img.height || img.naturalHeight || 1;
  const scale = Math.min(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = x + (w - dw) * 0.5;
  const dy = y + (h - dh) * 0.5;
  ctx.drawImage(img, dx, dy, dw, dh);
  return { dx, dy, dw, dh };
}

function renderClassic2DSchematic(ctx, actor, rect, { isGM = true, vis, ships = [] } = {}) {
  const { x, y, w, h } = rect;
  const lay = layoutSystem(actor, isGM);
  const g0 = lay.groups[0];
  const st0 = g0?.stars?.[0] || null;
  const starCol = st0 ? (STAR_TINT[st0.system?.starClass] || "#e9c46a") : "#5882b8";

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Космический фон + звёздное свечение
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const bg = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.max(w, h) * 0.65);
  bg.addColorStop(0, hexToRgba(starCol, 0.22));
  bg.addColorStop(0.32, "rgba(10, 16, 28, 0.96)");
  bg.addColorStop(1, "#04060b");
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Координатная сетка когитатора
  const ext = Math.max(460, lay.ext || 600);
  const scale = Math.min(w, h) / (ext * 2.18);
  const toPx = (wx, wy) => [cx + (wx - CX) * scale, cy + (wy - CY) * scale];

  ctx.strokeStyle = "rgba(186, 164, 118, 0.08)";
  ctx.lineWidth = 1;
  const stepPx = Math.max(48, Math.round(140 * scale));
  for (let gx = cx % stepPx; gx < x + w; gx += stepPx) {
    ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); ctx.stroke();
  }
  for (let gy = cy % stepPx; gy < y + h; gy += stepPx) {
    ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); ctx.stroke();
  }

  // Звёздная пыль фона (детерминированная)
  const seed = hashStr(actor?.id || "sys");
  for (let i = 0; i < 220; i++) {
    const rx = ((seed * (i + 17) * 2654435761) >>> 0) / 4294967296;
    const ry = ((seed * (i + 53) * 1597334677) >>> 0) / 4294967296;
    ctx.fillStyle = i % 7 === 0 ? "rgba(255,232,188,0.55)" : "rgba(208,224,248,0.34)";
    ctx.fillRect(x + rx * w, y + ry * h, i % 9 === 0 ? 2 : 1.2, i % 9 === 0 ? 2 : 1.2);
  }

  // Зона обитаемости
  if (g0?.bioIn > 0 && g0?.bioOut > g0.bioIn) {
    const [gx, gy] = toPx(g0.c[0], g0.c[1]);
    ctx.save();
    ctx.strokeStyle = "rgba(86, 220, 162, 0.14)";
    ctx.lineWidth = Math.max(4, (g0.bioOut - g0.bioIn) * scale);
    ctx.beginPath(); ctx.arc(gx, gy, ((g0.bioIn + g0.bioOut) * 0.5) * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // Пространственные зоны системы
  for (const z of (lay.systemZones || [])) {
    const cols = resolveZoneColors(z);
    const anc = systemZoneAnchor(z);
    const [ax, ay] = [cx + anc.x * scale, cy + anc.z * scale];
    ctx.save();
    ctx.fillStyle = hexToRgba(cols.primaryHex, 0.14);
    ctx.strokeStyle = hexToRgba(cols.primaryHex, 0.55);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 4]);
    if (z.shape === "cloud") {
      ctx.translate(cx + (z.x || 0) * scale, cy + (z.z || 0) * scale);
      ctx.rotate(((z.rot || 0) * Math.PI) / 180);
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(12, (z.rx || 120) * scale), Math.max(10, (z.rz || 90) * scale), 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(20, (z.rOut || 240) * scale), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.font = `600 10px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillStyle = cols.rimHex || "#e6d8b4";
    ctx.fillText(String(z.name || "").toUpperCase(), ax, ay);
  }

  // Астероидные пояса
  for (const bl of (lay.belts || [])) {
    const [bx, by] = toPx(bl.gr.c[0], bl.gr.c[1]);
    ctx.save();
    ctx.strokeStyle = "rgba(212, 188, 146, 0.22)";
    ctx.lineWidth = Math.max(5, 16 * scale);
    ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.arc(bx, by, bl.r * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  // Орбиты и тела
  const bodyScreenPos = new Map();
  for (const gr of lay.groups) {
    const [gx, gy] = toPx(gr.c[0], gr.c[1]);
    for (const o of gr.orbits) {
      ctx.save();
      ctx.strokeStyle = o.main ? hexToRgba(vis.accentHex, 0.45) : "rgba(176, 200, 228, 0.24)";
      ctx.lineWidth = o.main ? 1.35 : 0.9;
      if (!o.main) ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(gx, gy, o.r * scale, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // Звёзды группы
    gr.stars.forEach((st, si) => {
      const col = STAR_TINT[st.system?.starClass] || "#f2c86c";
      const off = gr.stars.length > 1 ? (si === 0 ? -10 : 10) : 0;
      const sx = gx + off, sy = gy;
      const sr = Math.max(10, (gr.gi === 0 ? 22 : 12));
      const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr * 2.2);
      sg.addColorStop(0, "#ffffff");
      sg.addColorStop(0.38, col);
      sg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(sx, sy, sr * 2.2, 0, Math.PI * 2); ctx.fill();
      bodyScreenPos.set(st.id, [sx, sy]);
    });
    // Планеты и спутники
    gr.orbits.forEach((o, oi) => {
      const deg = Number.isFinite(o.a0) ? o.a0 : ((oi * 137.5 + (hashStr(o.b.id) % 90)) % 360);
      const rad = (deg * Math.PI) / 180;
      const px = gx + Math.sin(rad) * o.r * scale;
      const py = gy - Math.cos(rad) * o.r * scale;
      const isGas = o.b.system?.bodyType === "gasGiant";
      const isMk = masked(o.b, isGM);
      const pr = isGas ? 11 : o.main ? 8.5 : 6.5;
      bodyScreenPos.set(o.b.id, [px, py]);

      ctx.save();
      ctx.fillStyle = isMk ? "#6dc8f2" : isGas ? "#d8a868" : o.main ? "#e8c878" : "#96b2cf";
      ctx.strokeStyle = "#080d18";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (isGas) {
        ctx.strokeStyle = "rgba(232, 206, 152, 0.55)";
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.ellipse(px, py, pr * 1.75, pr * 0.55, -0.35, 0, Math.PI * 2); ctx.stroke();
      }
      for (const m of (o.moons || [])) {
        const ma = ((Number(m.a0) || 45) * Math.PI) / 180;
        const mr = pr + Math.max(6, (m.r || 16) * scale * 0.48);
        const mx0 = px + Math.sin(ma) * mr;
        const my0 = py - Math.cos(ma) * mr;
        ctx.strokeStyle = "rgba(182, 208, 236, 0.28)";
        ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(px, py, mr, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = masked(m.b, isGM) ? "#78d2ff" : "#c6d2e0";
        ctx.beginPath(); ctx.arc(mx0, my0, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      const lbl = (isMk ? "Неопознанный сигнал" : o.b.name || "").toUpperCase();
      ctx.font = `600 10px ${FONT_MONO}`;
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(4, 7, 14, 0.94)";
      ctx.lineWidth = 3;
      ctx.strokeText(lbl, px, py + pr + 13);
      ctx.fillStyle = o.main ? "#fff2ce" : "#d8e2f0";
      ctx.fillText(lbl, px, py + pr + 13);
      ctx.restore();
    });
  }

  // Статические объекты: варп-разломы, поля битвы, аномалии
  for (const st of (lay.statics || [])) {
    const b = st.b;
    const bt = b.system?.bodyType;
    const isMk = masked(b, isGM);
    const [sx, sy] = toPx(st.x, st.y);
    bodyScreenPos.set(b.id, [sx, sy]);
    if (bt === "warpRift" && !isMk) {
      const rPath = normalizeRiftPath(b.system?.riftPath);
      const pal = resolveRiftPalette(b.system?.riftPalette);
      if (rPath.length >= 2) {
        const sp = sampleRiftSpline(rPath, 24);
        ctx.save();
        ctx.strokeStyle = pal.hex || "#e84a9a";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        sp.forEach((pt, idx) => {
          const rx = cx + pt.x * scale, ry = cy + pt.z * scale;
          if (idx === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
        });
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = pal.hex || "#e84a9a";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(sx, sy, 12, 5, -0.4, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    } else {
      ctx.save();
      ctx.fillStyle = bt === "shipGraveyard" ? "#d4ae60" : bt === "anomaly" ? "#ff6878" : "#80d0f8";
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 6, sy); ctx.lineTo(sx, sy + 6); ctx.lineTo(sx - 6, sy);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    const lbl = (isMk ? "Сигнал" : b.name || "").toUpperCase();
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.textAlign = "center";
    ctx.fillStyle = bt === "warpRift" ? "#ffbee8" : "#d8ccb2";
    ctx.fillText(lbl, sx, sy + 18);
  }

  // Точка Мандевилля
  const [mx, my] = toPx(lay.mandeville.x, lay.mandeville.y);
  ctx.save();
  ctx.strokeStyle = hexToRgba(vis.accentHex, 0.85);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(mx, my - 8); ctx.lineTo(mx + 8, my); ctx.lineTo(mx, my + 8); ctx.lineTo(mx - 8, my);
  ctx.closePath(); ctx.stroke();
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.textAlign = "left";
  ctx.fillStyle = hexToRgba(vis.accentHex, 0.94);
  ctx.fillText("ТОЧКА МАНДЕВИЛЛЯ", mx + 12, my + 3);
  ctx.restore();

  // Корабли в системе
  (ships || []).forEach((sh, idx) => {
    const anchor = (sh.body && bodyScreenPos.get(sh.body)) || [mx, my];
    const sx = anchor[0] + 18 + idx * 12;
    const sy = anchor[1] - 14 - idx * 8;
    ctx.save();
    ctx.fillStyle = sh.color || vis.accentHex;
    ctx.beginPath();
    ctx.moveTo(sx + 7, sy); ctx.lineTo(sx - 5, sy - 4); ctx.lineTo(sx - 3, sy); ctx.lineTo(sx - 5, sy + 4);
    ctx.closePath(); ctx.fill();
    ctx.font = `700 10px ${FONT_TITLE}`;
    ctx.textAlign = "left";
    ctx.fillStyle = "#fff6de";
    ctx.fillText(String(sh.name || "").toUpperCase(), sx + 10, sy + 3);
    ctx.restore();
  });

  ctx.restore();
}

function drawCartographicCartouche(ctx, W, H, mapRect, meta, { is3D = true, vis } = {}) {
  const goldHi = "#d4af5c";
  const goldLo = "#7d622e";
  const ivory = "#f6e8c8";
  const muted = "#b8ae96";
  const accent = vis?.accentHex || goldHi;

  // Двойная тёмно-золотая рамка листа
  ctx.save();
  ctx.strokeStyle = goldHi;
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, W - 28, H - 28);
  ctx.strokeStyle = goldLo;
  ctx.lineWidth = 1;
  ctx.strokeRect(21, 21, W - 42, H - 42);

  // Готические угловые скобы
  const corners = [[14, 14, 1, 1], [W - 14, 14, -1, 1], [14, H - 14, 1, -1], [W - 14, H - 14, -1, -1]];
  ctx.strokeStyle = "#f2d68a";
  ctx.lineWidth = 2.5;
  for (const [cx0, cy0, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx0, cy0 + dy * 26); ctx.lineTo(cx0, cy0); ctx.lineTo(cx0 + dx * 26, cy0);
    ctx.stroke();
    ctx.fillStyle = "#f2d68a";
    ctx.beginPath(); ctx.arc(cx0 + dx * 10, cy0 + dy * 10, 2.2, 0, Math.PI * 2); ctx.fill();
  }

  // Верхний картуш
  const headY = 28, headH = 82;
  ctx.fillStyle = "rgba(8, 11, 19, 0.94)";
  ctx.fillRect(28, headY, W - 56, headH);
  ctx.strokeStyle = "rgba(204, 168, 94, 0.52)";
  ctx.lineWidth = 1;
  ctx.strokeRect(28.5, headY + 0.5, W - 57, headH - 1);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillStyle = accent;
  ctx.fillText("ИМПЕРСКАЯ КАРТОГРАФИЯ  //  АСТРОГРАФИЧЕСКАЯ КАРТА СИСТЕМЫ", 46, headY + 21);

  ctx.font = `700 28px ${FONT_TITLE}`;
  ctx.fillStyle = ivory;
  ctx.fillText(String(meta.systemName || "").toUpperCase(), 46, headY + 53);

  ctx.font = `500 13px ${FONT_MONO}`;
  ctx.fillStyle = muted;
  ctx.fillText(`${meta.sectorSubtitle}  ·  ${meta.starSummary}`, 46, headY + 73);

  // Правая часть шапки: код пластины и компасная роза
  const roseX = W - 78, roseY = headY + 41;
  ctx.textAlign = "right";
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.fillStyle = goldHi;
  ctx.fillText(meta.plateCode, roseX - 36, headY + 34);
  ctx.font = `500 10.5px ${FONT_MONO}`;
  ctx.fillStyle = muted;
  ctx.fillText(is3D ? "ПРОЕКЦИЯ: 3D ГОЛОЛИТ" : "ПРОЕКЦИЯ: 2D АСТРОСХЕМА", roseX - 36, headY + 52);
  ctx.fillText("РУБЕЖ: ТОЧКА МАНДЕВИЛЛЯ", roseX - 36, headY + 69);

  // Мини-астролябия
  ctx.strokeStyle = goldHi;
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(roseX, roseY, 22, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(212, 175, 92, 0.45)";
  ctx.beginPath(); ctx.arc(roseX, roseY, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(roseX, roseY - 26); ctx.lineTo(roseX, roseY + 26);
  ctx.moveTo(roseX - 26, roseY); ctx.lineTo(roseX + 26, roseY);
  ctx.stroke();
  ctx.fillStyle = "#f4d482";
  ctx.beginPath();
  ctx.moveTo(roseX, roseY - 19); ctx.lineTo(roseX + 4, roseY - 4); ctx.lineTo(roseX, roseY - 8); ctx.lineTo(roseX - 4, roseY - 4);
  ctx.closePath(); ctx.fill();

  // Внутренняя рамка карты + риски пеленга Точки Мандевилля
  const { x: mx, y: my, w: mw, h: mh } = mapRect;
  ctx.strokeStyle = "rgba(212, 175, 92, 0.65)";
  ctx.lineWidth = 1.25;
  ctx.strokeRect(mx - 0.5, my - 0.5, mw + 1, mh + 1);

  ctx.strokeStyle = "rgba(212, 175, 92, 0.52)";
  ctx.lineWidth = 1;
  ctx.font = `600 9.5px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(224, 198, 132, 0.78)";
  for (let i = 1; i < 12; i++) {
    const tx = mx + (mw * i) / 12;
    const major = i === 6;
    const len = major ? 9 : 4.5;
    ctx.beginPath();
    ctx.moveTo(tx, my); ctx.lineTo(tx, my + len);
    ctx.moveTo(tx, my + mh); ctx.lineTo(tx, my + mh - len);
    ctx.stroke();
    if (major) {
      ctx.textAlign = "center";
      ctx.fillText("000° С", tx, my + 20);
      ctx.fillText("180° Ю", tx, my + mh - 13);
    }
  }
  for (let i = 1; i < 8; i++) {
    const ty = my + (mh * i) / 8;
    const major = i === 4;
    const len = major ? 9 : 4.5;
    ctx.beginPath();
    ctx.moveTo(mx, ty); ctx.lineTo(mx + len, ty);
    ctx.moveTo(mx + mw, ty); ctx.lineTo(mx + mw - len, ty);
    ctx.stroke();
    if (major) {
      ctx.textAlign = "left";
      ctx.fillText("270° З", mx + 12, ty + 3);
      ctx.textAlign = "right";
      ctx.fillText("090° В", mx + mw - 12, ty + 3);
    }
  }

  // Нижняя полоса легенды системы
  const footY = my + mh + 10;
  const footH = H - footY - 26;
  ctx.fillStyle = "rgba(8, 11, 19, 0.94)";
  ctx.fillRect(28, footY, W - 56, footH);
  ctx.strokeStyle = "rgba(204, 168, 94, 0.48)";
  ctx.lineWidth = 1;
  ctx.strokeRect(28.5, footY + 0.5, W - 57, footH - 1);

  const c = meta.counts;
  const pills = [
    { col: "#e8c878", txt: `ЗВЁЗДЫ: ${c.stars}` },
    { col: "#78b8e8", txt: `ПЛАНЕТЫ: ${c.planets}` },
    { col: "#d8a45c", txt: `ГИГАНТЫ: ${c.gasGiants}` },
    { col: "#8ce0b8", txt: `СТАНЦИИ: ${c.stations}` },
    { col: "#c4b08e", txt: `ПОЯСА: ${c.belts}` },
    { col: "#f058a4", txt: `РАЗЛОМЫ: ${c.rifts}` },
    { col: "#d6a44e", txt: `ОСТОВЫ: ${c.graveyards}` },
    { col: "#7ae2ff", txt: `ФЛОТ: ${c.ships}` }
  ];
  let px = 44;
  const row1Y = footY + 26;
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.textAlign = "left";
  for (const p of pills) {
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(px + 4, row1Y - 4, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ivory;
    ctx.fillText(p.txt, px + 13, row1Y);
    px += ctx.measureText(p.txt).width + 32;
  }

  const row2Y = footY + 52;
  ctx.font = `500 11.5px ${FONT_MONO}`;
  const bodiesTxt = meta.keyBodies.length
    ? `КЛЮЧЕВЫЕ ТЕЛА: ${meta.keyBodies.map(b => b.name).join(" · ")}`
    : "КЛЮЧЕВЫЕ ТЕЛА: НЕ ЗАФИКСИРОВАНЫ";
  const hazTxt = meta.hazards.length
    ? `  |  ОПАСНОСТИ: ${meta.hazards.map(hz => hz.name).join(" · ")}`
    : "";
  ctx.fillStyle = muted;
  ctx.fillText((bodiesTxt + hazTxt).slice(0, 172), 44, row2Y);
  ctx.restore();
}

/**
 * Собирает финальный высокоразрешающий Canvas (`1920 × 1160`) с картой системы и имперским картушем.
 * В 3D WebGL2 вызывает `renderImmediate()` синхронно прямо перед `drawImage(glCanvas)` (гарантия непустого кадра!).
 */
export function composeSystemHandoutCanvas(actor, {
  isGM = Boolean(globalThis.game?.user?.isGM),
  sectorName = "",
  ships = [],
  captureSource = null,
  width = 1920,
  height = 1160
} = {}) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const cap = captureSource || (D.engine !== "classic" ? getRegisteredSystem3DCapture(actor?.id) : null);
  const use3D = Boolean(cap?.glCanvas && cap?.ovCanvas && cap.glCanvas.width > 0 && cap.glCanvas.height > 0);
  const vis = cap?.vis || resolveVisualPalette(null, sectorName || actor?.name || "system");
  const meta = collectSystemCartoucheMeta(actor, { isGM, sectorName: sectorName || safeActiveAtlasName(), ships });

  ctx.fillStyle = "#04060c";
  ctx.fillRect(0, 0, width, height);

  const mapRect = { x: 28, y: 120, w: width - 56, h: height - 226 };
  ctx.fillStyle = "#03050a";
  ctx.fillRect(mapRect.x, mapRect.y, mapRect.w, mapRect.h);

  if (use3D) {
    // Синхронный рендер свежего кадра WebGL2 прямо перед drawImage (preserveDrawingBuffer: false)
    if (typeof cap.renderImmediate === "function") cap.renderImmediate();
    ctx.save();
    ctx.beginPath();
    ctx.rect(mapRect.x, mapRect.y, mapRect.w, mapRect.h);
    ctx.clip();
    drawAspectFitImage(ctx, cap.glCanvas, mapRect.x, mapRect.y, mapRect.w, mapRect.h);
    drawAspectFitImage(ctx, cap.ovCanvas, mapRect.x, mapRect.y, mapRect.w, mapRect.h);
    ctx.restore();
  } else {
    renderClassic2DSchematic(ctx, actor, mapRect, { isGM, vis, ships });
  }

  drawCartographicCartouche(ctx, width, height, mapRect, meta, { is3D: use3D, vis });
  return { canvas, meta, is3D: use3D, width, height };
}

async function tryUploadHandoutPng(canvas, fileName) {
  const FP = globalThis.foundry?.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
  if (typeof FP?.upload !== "function" || typeof File !== "function" || typeof canvas?.toBlob !== "function") return "";
  try {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
    if (!blob) return "";
    const worldId = globalThis.game?.world?.id || "";
    const dir = worldId ? `worlds/${worldId}/handouts` : "";
    if (dir && typeof FP.createDirectory === "function") {
      try { await FP.createDirectory("data", dir); } catch { /* уже существует */ }
    }
    const file = new File([blob], fileName, { type: "image/png" });
    const res = await FP.upload("data", dir, file, {}, { notify: false });
    return String(res?.path || "");
  } catch (err) {
    console.warn("warhammer-dbc | handout PNG upload fallback to inline dataUrl:", err);
    return "";
  }
}

/**
 * Экспортирует карту звёздной системы в PNG-файл (`mode: "download"`)
 * или создаёт игровой хендаут в Журнале Foundry (`mode: "journal"`).
 */
export async function exportSystemMapHandout(actor, {
  mode = "download",
  isGM = Boolean(globalThis.game?.user?.isGM),
  sectorName = "",
  ships = [],
  captureSource = null
} = {}) {
  if (!actor) return { ok: false, reason: "no-actor" };
  const built = composeSystemHandoutCanvas(actor, { isGM, sectorName, ships, captureSource });
  if (!built?.canvas) return { ok: false, reason: "no-canvas" };

  const fileName = slugifySystemFileName(actor.name);
  const dataUrl = built.canvas.toDataURL("image/png");

  if (mode === "journal") {
    if (!globalThis.game?.user?.isGM) {
      globalThis.ui?.notifications?.warn?.("Создание хендаута в Журнале доступно только Мастеру.");
      return { ok: false, reason: "not-gm" };
    }
    const uploadedPath = await tryUploadHandoutPng(built.canvas, fileName);
    const L = globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS;
    let folder = globalThis.game?.folders?.find?.(f => f.type === "JournalEntry" && f.name === "Хендауты систем") || null;
    if (!folder && typeof globalThis.Folder?.create === "function") {
      try { folder = await globalThis.Folder.create({ name: "Хендауты систем", type: "JournalEntry", sorting: "a" }); } catch { folder = null; }
    }
    const pages = uploadedPath
      ? [
          { name: "Астрографическая карта", type: "image", src: uploadedPath, image: { caption: `${built.meta.systemName} · ${built.meta.starSummary}` } },
          { name: "Справка когитатора", type: "text", text: { content: buildHandoutJournalPageHtml(built.meta, "") } }
        ]
      : [
          { name: "Астрографическая карта", type: "text", text: { content: buildHandoutJournalPageHtml(built.meta, dataUrl) } }
        ];
    const entry = await globalThis.JournalEntry.create({
      name: `Карта системы: ${built.meta.systemName}`,
      folder: folder?.id ?? null,
      ownership: { default: L?.OBSERVER ?? 2 },
      flags: { "warhammer-dbc": { systemActorUuid: actor.uuid || "", handoutPlateCode: built.meta.plateCode } },
      pages
    });
    entry?.sheet?.render?.({ force: true });
    globalThis.ui?.notifications?.info?.(`Создан хендаут системы «${built.meta.systemName}» (доступен игрокам).`);
    return { ok: true, mode: "journal", fileName, entry, meta: built.meta, uploadedPath };
  }

  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  globalThis.ui?.notifications?.info?.(`Карта системы сохранена: ${fileName}`);
  return { ok: true, mode: "download", fileName, dataUrl, meta: built.meta, is3D: built.is3D };
}

/** Быстрый экспорт системы по ID (для горячей клавиши E в слое системы). */
export async function exportSystemById(sysId, rtCtx = null, { mode = "download" } = {}) {
  const actor = sysId ? globalThis.game?.actors?.get?.(sysId) : null;
  if (!actor || actor.type !== "starSystem") return { ok: false, reason: "no-actor" };
  const ships = (rtCtx?.A ? fleetList(rtCtx.A) : []).filter(f => f.sys === actor.id && !f.inWarp);
  return exportSystemMapHandout(actor, {
    mode,
    isGM: Boolean(globalThis.game?.user?.isGM),
    sectorName: rtCtx?.sectorName || "",
    ships
  });
}

/**
 * Открывает компактный выбор формата экспорта (WhDialog):
 * «Скачать PNG» или «Создать хендаут в Журнале (для игроков)».
 */
export function openSystemExportDialog(actor, {
  isGM = Boolean(globalThis.game?.user?.isGM),
  sectorName = "",
  ships = [],
  captureSource = null
} = {}) {
  if (!actor) return null;
  const cap = captureSource || (D.engine !== "classic" ? getRegisteredSystem3DCapture(actor.id) : null);
  const is3D = Boolean(cap?.glCanvas && cap?.ovCanvas && cap.glCanvas.width > 0);
  const meta = collectSystemCartoucheMeta(actor, { isGM, sectorName: sectorName || safeActiveAtlasName(), ships });

  const dlg = new WhDialog({
    title: `Экспорт карты — ${meta.systemName}`,
    content: buildExportChoiceDialogHtml(meta, { is3D, isGM }),
    buttons: {
      download: {
        icon: '<i class="fa-solid fa-download"></i>',
        label: "Скачать PNG",
        callback: () => exportSystemMapHandout(actor, { mode: "download", isGM, sectorName, ships, captureSource })
      },
      journal: {
        condition: isGM,
        icon: '<i class="fa-solid fa-book-atlas"></i>',
        label: "Создать хендаут в Журнале (для игроков)",
        callback: () => exportSystemMapHandout(actor, { mode: "journal", isGM, sectorName, ships, captureSource })
      },
      cancel: {
        icon: '<i class="fa-solid fa-xmark"></i>',
        label: "Отмена"
      }
    },
    default: "download"
  }, {
    classes: ["wh-sx-dlg"],
    width: 440
  });
  dlg.render(true);
  return dlg;
}
