// module/apps/hacking/games/netmap.mjs
// Рендерер мини-игры №8 «Топология Ноосферы» (узлы, свечи, демоны, дуэль с ИСБ).

import { esc } from "../../../helpers/html.mjs";
import {
  canCaptureNetmapNode,
  createNetmapState,
  stepNetmapCapture,
  stepNetmapIceTurn
} from "../../../helpers/hacking-engines-ext.mjs";
import { clamp } from "../../../helpers/hacking/rng.mjs";
import { hackSfx } from "../audio.mjs";

const NODE_META = {
  entry:    { glyph: "◈", title: "Точка входа" },
  core:     { glyph: "✦", title: "Ядро когитатора (цель)" },
  ice_base: { glyph: "❖", title: "База ИСБ" },
  daemon:   { glyph: "☠", title: "Демонический узел (сжигает свечи и поднимает тревогу!)" },
  sanctum:  { glyph: "✙", title: "Кэш-святилище (+2 свечи, −18% тревоги)" },
  key:      { glyph: "⚷", title: "Узел-ключ (отпирает /seal)" },
  locked:   { glyph: "⛨", title: "Запечатанный барьер (нужен /key)" },
  normal:   { glyph: "●", title: "Директория сети" }
};

export function mountNetmapGame(stage, puzzle, api) {
  let state = createNetmapState(puzzle);
  let hintNodeId = -1;
  let capturingId = -1;
  let capTimer = null;
  let iceTimer = null;
  let destroyed = false;

  const isDuel = puzzle.mode === "duel";

  const clearTimers = () => {
    if (capTimer) { clearTimeout(capTimer); capTimer = null; }
    if (iceTimer) { clearTimeout(iceTimer); iceTimer = null; }
  };

  const render = () => {
    if (destroyed) return;
    const byId = new Map(puzzle.nodes.map(n => [n.id, n]));
    const frontier = new Set();
    if (state.status === "playing" && capturingId < 0) {
      for (const n of puzzle.nodes) {
        if (canCaptureNetmapNode(puzzle, state, n.id).ok) frontier.add(n.id);
      }
    }

    const edgesSvg = puzzle.edges.map(([u, v]) => {
      const a = byId.get(u);
      const b = byId.get(v);
      if (!a || !b) return "";
      const bothPlayer = state.playerOwned.has(u) && state.playerOwned.has(v);
      const bothIce = state.iceOwned.has(u) && state.iceOwned.has(v);
      const toFrontier = (state.playerOwned.has(u) && frontier.has(v)) || (state.playerOwned.has(v) && frontier.has(u));
      const cls = bothPlayer ? "is-player" : bothIce ? "is-ice" : toFrontier ? "is-front" : "";
      return `<line class="hk-nm-edge ${cls}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    }).join("");

    const nodesSvg = puzzle.nodes.map(n => {
      const owned = state.playerOwned.has(n.id);
      const ice = state.iceOwned.has(n.id);
      const avail = frontier.has(n.id);
      const isHint = n.id === hintNodeId && !owned;
      const isCap = n.id === capturingId;
      const isSealed = n.type === "locked" && !state.keyUnlocked;
      const meta = NODE_META[n.type] || NODE_META.normal;
      const r = n.type === "core" || n.type === "entry" || n.type === "ice_base" ? 24 : 20;
      const dots = "•".repeat(clamp(n.sanctity || 1, 1, 3));
      const cls = [
        "hk-nm-node",
        `t-${n.type}`,
        owned ? "is-player" : "",
        ice ? "is-ice" : "",
        avail ? "is-avail" : "",
        isSealed ? "is-sealed" : "",
        isHint ? "is-hint" : "",
        isCap ? "is-cap" : ""
      ].filter(Boolean).join(" ");

      const costPill = !owned && n.candleCost > 0
        ? `<g class="hk-nm-cost" transform="translate(${r - 2}, ${-r + 2})"><circle r="8.5"/><text dy="3.5">${n.candleCost}</text></g>`
        : "";
      const tip = `${n.name} · ${meta.title} · Святость ${n.sanctity} · Свечи: ${n.candleCost} · Риск +${n.detectRisk}%`;

      return `
        <g class="${cls}" data-nm-node="${n.id}" transform="translate(${n.x}, ${n.y})">
          <title>${esc(tip)}</title>
          ${avail || isHint ? `<circle class="hk-nm-halo" r="${r + 6}"/>` : ""}
          <circle class="hk-nm-body" r="${r}"/>
          <text class="hk-nm-glyph" dy="5">${meta.glyph}</text>
          ${costPill}
          <text class="hk-nm-name" y="${r + 12}">${esc(n.name)}</text>
          ${!owned && n.type !== "entry" ? `<text class="hk-nm-sanc" y="${-r - 3}">${dots}</text>` : ""}
        </g>
      `;
    }).join("");

    const detCls = state.detection >= 75 ? "is-crit" : state.detection >= 45 ? "is-warn" : "";
    const statusLine = capturingId >= 0
      ? `Захват узла ${byId.get(capturingId)?.name || ""}… преодоление защиты`
      : (state.lastMsg || (isDuel
        ? "Дуэль с ИСБ: захватывайте соседние узлы и доберитесь до /core раньше системы защиты!"
        : "Проложите путь от /entry к /core. Берегите свечи и избегайте демонических узлов (☠)."));

    stage.innerHTML = `
      <div class="hk-netmap">
        <div class="hk-subbar">
          <div class="hk-nm-stat" data-tooltip="Ритуальные свечи (энергия захвата)">
            <i class="fa-solid fa-fire-flame-curved"></i> Свечи: <b>${state.candles}</b> / ${puzzle.candlesMax}
          </div>
          <div class="hk-nm-detect ${detCls}" data-tooltip="Обнаружение диагностической системой (100% = провал)">
            <span>Тревога: <b>${state.detection}%</b></span>
            <div class="hk-nm-dbar"><i style="width:${clamp(state.detection, 0, 100)}%"></i></div>
          </div>
          ${isDuel
            ? `<span class="hk-nm-score"><b class="is-ok">Вы ${state.playerOwned.size}</b> : <b class="is-bad">ИСБ ${state.iceOwned.size}</b></span>`
            : `<span class="hk-nm-score">${state.keyUnlocked ? '<i class="fa-solid fa-key is-ok"></i> Ключ взят' : "Проникновение"}</span>`}
        </div>

        <div class="hk-nm-board">
          <svg class="hk-nm-svg" viewBox="0 0 ${puzzle.width} ${puzzle.height}" preserveAspectRatio="xMidYMid meet">
            <defs>
              <pattern id="hk-nm-grid" width="34" height="34" patternUnits="userSpaceOnUse">
                <path d="M 34 0 L 0 0 0 34" fill="none" stroke="color-mix(in srgb, var(--cs-acc, #5bf0a8) 10%, transparent)" stroke-width="1"/>
              </pattern>
            </defs>
            <rect width="${puzzle.width}" height="${puzzle.height}" fill="url(#hk-nm-grid)"/>
            <g class="hk-nm-edges">${edgesSvg}</g>
            <g class="hk-nm-nodes">${nodesSvg}</g>
          </svg>
        </div>

        <div class="hk-nm-foot">
          <span class="hk-nm-msg">${esc(statusLine)}</span>
          <span class="hk-nm-legend">
            <span>◈ Вход</span><span>✦ Ядро</span><span>✙ +2 свечи</span><span>☠ Демон</span>
          </span>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-nm-node]").forEach(el => {
      el.addEventListener("click", () => {
        if (api.isEnded() || capturingId >= 0 || state.status !== "playing") return;
        const id = Number(el.dataset.nmNode);
        const chk = canCaptureNetmapNode(puzzle, state, id);
        if (!chk.ok) {
          hackSfx.rattle();
          state = { ...state, lastMsg: chk.reason };
          render();
          return;
        }
        const nd = chk.node;
        const capDelay = Math.min(520, Math.max(120, Math.round((nd.captureMs || 260) * 0.55)));
        capturingId = id;
        hackSfx.shift();
        render();

        capTimer = setTimeout(() => {
          capTimer = null;
          capturingId = -1;
          if (destroyed || api.isEnded()) return;
          const res = stepNetmapCapture(puzzle, state, id);
          if (!res.ok) { render(); return; }
          state = res.state;
          if (id === hintNodeId) hintNodeId = -1;
          if (nd.type === "daemon") {
            hackSfx.bad();
            api.addMistake();
          } else {
            hackSfx.good();
          }
          render();

          if (state.status === "won") {
            api.finish(true, `Ядро когитатора захвачено! Осталось свечей: ${state.candles}, тревога: ${state.detection}%.`);
            return;
          }
          if (state.status === "lost") {
            api.finish(false, state.lastMsg || "Вторжение в сеть когитатора провалено.");
            return;
          }

          if (isDuel) {
            iceTimer = setTimeout(() => {
              iceTimer = null;
              if (destroyed || api.isEnded() || state.status !== "playing") return;
              const iceRes = stepNetmapIceTurn(puzzle, state);
              state = iceRes.state;
              if (iceRes.moved) hackSfx.rattle();
              render();
              if (state.status === "won") {
                api.finish(true, `ИСБ подавлена (${state.playerOwned.size}:${state.iceOwned.size} узлов)!`);
              } else if (state.status === "lost") {
                api.finish(false, state.lastMsg || "Система безопасности опередила вторжение.");
              }
            }, 260);
          }
        }, capDelay);
      });
    });
  };

  render();

  return {
    useHint() {
      if (api.isEnded() || state.status !== "playing") return false;
      const onPath = (puzzle.solutionPath || []).find(id => !state.playerOwned.has(id) && canCaptureNetmapNode(puzzle, state, id).ok);
      const fallback = puzzle.nodes.find(n => canCaptureNetmapNode(puzzle, state, n.id).ok && n.type !== "daemon")?.id;
      const target = onPath ?? fallback;
      if (target === undefined) return false;
      hintNodeId = target;
      state = { ...state, detection: Math.max(0, state.detection - 10), lastMsg: "Подсказка: подсвечен оптимальный следующий узел (−10% тревоги)." };
      hackSfx.hint();
      render();
      return true;
    },
    destroy() {
      destroyed = true;
      clearTimers();
    }
  };
}
