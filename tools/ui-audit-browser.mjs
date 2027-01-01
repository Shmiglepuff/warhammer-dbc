// tools/ui-audit-browser.mjs
// Self-contained browser-side UI/UX geometry, WCAG contrast, overflow, button-consistency,
// image-quality, overlap, and localization leak auditor for live Foundry VTT (warhammer-dbc).
//
// Usage A (foundry-browser MCP `execute_js` or DevTools console):
//   Paste/import and call `await window.__whdbcUiAudit({ themes: ["imperium","chaos","necron"] })`
// Usage B (via `node tools/ui-audit.mjs --cdp http://127.0.0.1:9222`):
//   Injected automatically over Chrome DevTools Protocol (zero dependencies).

export function buildBrowserAuditScript(options = {}) {
  const optsJson = JSON.stringify(options);
  return `(async function whdbcUiAudit(userOpts) {
  const opts = Object.assign({
    selector: ".window-app, .application, .whdbc, #sector-atlas, #veil-console",
    minContrastText: 3.5,
    minContrastBtn: 3.0,
    maxHeightSpreadPx: 8,
    checkThemes: null, // e.g. ["imperium","chaos","night","necron","aeldari","drukhari"]
    clickTabs: false
  }, ${optsJson}, userOpts || {});

  function parseRgba(str) {
    if (!str || str === "transparent" || str === "none") return [0, 0, 0, 0];
    const m = String(str).match(/rgba?\\((\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)(?:[,\\s/]+(\\d*(?:\\.\\d+)?))?/i);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  }

  function blendOver(fg, bg) {
    const a = fg[3];
    return [
      fg[0] * a + bg[0] * (1 - a),
      fg[1] * a + bg[1] * (1 - a),
      fg[2] * a + bg[2] * (1 - a),
      1
    ];
  }

  function effectiveBg(el) {
    const layers = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      const c = parseRgba(cs.backgroundColor);
      if (c && c[3] > 0.01) {
        layers.push(c);
        if (c[3] >= 0.99) break;
      }
      cur = cur.parentElement;
    }
    let bg = [14, 15, 18, 1]; // Foundry dark backdrop fallback
    for (let i = layers.length - 1; i >= 0; i--) bg = blendOver(layers[i], bg);
    return bg;
  }

  function luminance(rgb) {
    const [r, g, b] = rgb.slice(0, 3).map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(rgb1, rgb2) {
    const l1 = luminance(rgb1), l2 = luminance(rgb2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  function shortSel(el) {
    const tag = el.tagName.toLowerCase();
    const id = el.id ? "#" + el.id : "";
    const cls = [...(el.classList || [])].slice(0, 3).map(c => "." + c).join("");
    const txt = (el.innerText || el.getAttribute("aria-label") || el.getAttribute("data-tooltip") || "").trim().replace(/\\s+/g, " ").slice(0, 32);
    return tag + id + cls + (txt ? " [" + txt + "]" : "");
  }

  function scanRoot(rootEl) {
    const issues = {
      overflow: [],
      lowContrast: [],
      buttonHeightVariance: [],
      brokenImages: [],
      blurryImages: [],
      overlappingButtons: [],
      rawI18nKeys: [],
      englishLeaks: []
    };

    const buttons = [...rootEl.querySelectorAll("button, .btn, a.item, [role='button'], [data-action], [data-ncr], .sheet-tabs .item, nav.tabs a")].filter(isVisible);

    // 1) Text overflow & clipping + contrast on buttons/tabs
    const byParent = new Map();
    for (const el of buttons) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 3 && cs.overflowX !== "auto" && cs.overflowX !== "scroll") {
        const txt = (el.innerText || "").trim();
        if (txt.length >= 2) {
          issues.overflow.push({
            el: shortSel(el),
            scrollW: Math.round(el.scrollWidth),
            clientW: Math.round(el.clientWidth),
            overflowPx: Math.round(el.scrollWidth - el.clientWidth)
          });
        }
      }
      if (el.scrollHeight > el.clientHeight + 4 && cs.overflowY !== "auto" && cs.overflowY !== "scroll") {
        const txt = (el.innerText || "").trim();
        if (txt.length >= 2) {
          issues.overflow.push({
            el: shortSel(el),
            scrollH: Math.round(el.scrollHeight),
            clientH: Math.round(el.clientHeight),
            overflowPx: Math.round(el.scrollHeight - el.clientHeight),
            axis: "y"
          });
        }
      }

      // Contrast check (skip pure icon-only buttons with no text)
      const txt = (el.innerText || "").trim();
      if (txt.length >= 2 && !cs.backgroundImage.includes("url(")) {
        const fg = parseRgba(cs.color);
        if (fg && fg[3] > 0.2) {
          const bg = effectiveBg(el);
          const ratio = contrastRatio(blendOver(fg, bg), bg);
          if (ratio < opts.minContrastBtn) {
            issues.lowContrast.push({
              el: shortSel(el),
              ratio: Number(ratio.toFixed(2)),
              fg: cs.color,
              bg: "rgb(" + bg.slice(0, 3).map(Math.round).join(",") + ")"
            });
          }
        }
      }

      // Group sibling buttons by parent for height-spread & overlap checks
      const p = el.parentElement;
      if (p) {
        if (!byParent.has(p)) byParent.set(p, []);
        byParent.get(p).push({ el, r });
      }
    }

    // 2) Sibling button height consistency & bounding-box overlaps
    for (const [parent, list] of byParent) {
      if (list.length < 2) continue;
      const heights = list.map(x => x.r.height).sort((a, b) => a - b);
      const spread = heights[heights.length - 1] - heights[0];
      if (spread > opts.maxHeightSpreadPx && heights[0] >= 18 && heights[heights.length - 1] <= 72) {
        issues.buttonHeightVariance.push({
          container: shortSel(parent),
          count: list.length,
          minH: Math.round(heights[0]),
          maxH: Math.round(heights[heights.length - 1]),
          spreadPx: Math.round(spread)
        });
      }
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i].r, b = list[j].r;
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 4 && oy > 4) {
            issues.overlappingButtons.push({
              a: shortSel(list[i].el),
              b: shortSel(list[j].el),
              overlapPx: Math.round(ox) + "x" + Math.round(oy)
            });
          }
        }
      }
    }

    // 3) Broken or severely upscaled ("шакальные") images
    for (const img of rootEl.querySelectorAll("img")) {
      if (!isVisible(img)) continue;
      const r = img.getBoundingClientRect();
      if (!img.complete || img.naturalWidth === 0) {
        issues.brokenImages.push({ src: img.getAttribute("src"), el: shortSel(img) });
      } else if (r.width >= 80 && img.naturalWidth > 0 && r.width / img.naturalWidth > 1.75) {
        issues.blurryImages.push({
          src: img.getAttribute("src"),
          display: Math.round(r.width) + "x" + Math.round(r.height),
          natural: img.naturalWidth + "x" + img.naturalHeight,
          upscale: Number((r.width / img.naturalWidth).toFixed(2))
        });
      }
    }

    // 4) Raw WHDBC.* keys & English text leaks in labels/headers/buttons
    const textEls = rootEl.querySelectorAll("button, h1, h2, h3, h4, label, th, .tab, .item");
    const allowEn = /^(?:WS|BS|S|T|A|I|P|W|F|Inf|Cor|XP|AP|PR|PF|CR|HP|RoF|Pen|Dmg|Rng|Good\\.Q|Best\\.Q|Poor\\.Q|Comm\\.Q|Relic\\.Q|Size|Machine|From Beyond|Dark Sight|Fear|Tearing|Proven|Reliable|Gauss|Arc|Blast|Spray|Melta|Flame|Haywire|Hoverer|Flyer|WebGL|2D|3D|HUD|OK|ID|URL)$/i;
    for (const el of textEls) {
      if (!isVisible(el) || el.children.length > 2) continue;
      const t = (el.innerText || "").trim();
      if (!t || t.length > 80) continue;
      if (/\\bWHDBC\\.[A-Za-z0-9_.-]+/.test(t)) {
        issues.rawI18nKeys.push({ el: shortSel(el), text: t });
      } else if (!/[А-Яа-яЁё]/.test(t)) {
        const words = t.match(/[A-Za-z]{4,}/g) || [];
        if (words.length >= 2 && !words.every(w => allowEn.test(w))) {
          issues.englishLeaks.push({ el: shortSel(el), text: t });
        }
      }
    }

    return {
      window: shortSel(rootEl),
      buttonCount: buttons.length,
      counts: Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, v.length])),
      issues: Object.fromEntries(Object.entries(issues).map(([k, v]) => [k, v.slice(0, 15)]))
    };
  }

  async function runPass(label) {
    const roots = [...document.querySelectorAll(opts.selector)].filter(isVisible);
    return {
      label,
      theme: [...document.documentElement.classList].find(c => c.startsWith("wh-theme-")) || "default",
      windowsScanned: roots.length,
      windows: roots.map(scanRoot)
    };
  }

  const results = [];
  if (Array.isArray(opts.checkThemes) && opts.checkThemes.length) {
    const html = document.documentElement;
    const origClasses = [...html.classList].filter(c => c.startsWith("wh-theme-"));
    for (const th of opts.checkThemes) {
      for (const c of [...html.classList]) if (c.startsWith("wh-theme-")) html.classList.remove(c);
      if (th && th !== "default" && th !== "imperium") html.classList.add("wh-theme-" + th);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      results.push(await runPass("theme:" + th));
    }
    for (const c of [...html.classList]) if (c.startsWith("wh-theme-")) html.classList.remove(c);
    for (const c of origClasses) html.classList.add(c);
  } else {
    results.push(await runPass("current"));
  }

  return {
    timestamp: new Date().toISOString(),
    viewport: { w: window.innerWidth, h: window.innerHeight },
    passes: results
  };
})`;
}

// Allow direct ESM import or CLI dump (`node tools/ui-audit-browser.mjs`)
const isMain = typeof process !== "undefined" && process.argv?.[1]?.endsWith("ui-audit-browser.mjs");
if (isMain) {
  console.log(buildBrowserAuditScript());
}
