import test from "node:test";
import assert from "node:assert/strict";

function installStyleHost(t, outcomes, layered = true) {
  const elements = [];
  const document = {
    documentElement: {},
    readyState: "complete",
    styleSheets: [{
      href: "styles/warhammer-dbc.css",
      ownerRule: { layerName: layered ? "system" : "" }
    }],
    createElement(tag) {
      return {
        tag, dataset: {}, listeners: {},
        addEventListener(event, callback) { this.listeners[event] = callback; },
        remove() { this.isConnected = false; }
      };
    },
    head: {
      querySelector() { return elements.find(e => e.isConnected); },
      insertBefore() {},
      appendChild(el) {
        const outcome = outcomes.shift();
        el.isConnected = true;
        elements.push(el);
        queueMicrotask(() => {
          if (outcome === "error") return el.listeners.error();
          const sheet = { cssRules: outcome === "load" ? [{}] : [] };
          el.sheet = layered ? { cssRules: [{ styleSheet: sheet }] } : sheet;
          el.listeners.load();
        });
      }
    }
  };
  const previous = { document: globalThis.document, getComputedStyle: globalThis.getComputedStyle };
  t.after(() => Object.assign(globalThis, previous));
  globalThis.document = document;
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "1" });
  return elements;
}

test("Ленивый CSS сектора повторяет загрузку после пустого @import и восстанавливает снятый слой", async t => {
  const elements = installStyleHost(t, ["empty", "load", "load"]);
  const { ensureRequiredStyle } = await import("../module/helpers/lazy-css.mjs?sector-retry");
  await Promise.all([ensureRequiredStyle("sector"), ensureRequiredStyle("sector")]);
  assert.equal(elements.length, 2);
  assert.equal(elements[0].isConnected, false);
  assert.equal(elements[1].tag, "style");
  await ensureRequiredStyle("sector");
  assert.equal(elements.length, 2);
  elements[1].remove();
  await ensureRequiredStyle("sector");
  assert.equal(elements.length, 3);
});

test("При двух сетевых ошибках сектор остаётся закрытым, повторное открытие снова запрашивает CSS", async t => {
  const elements = installStyleHost(t, ["error", "error", "load"], false);
  const { ensureRequiredStyle } = await import("../module/helpers/lazy-css.mjs?sector-offline");
  await assert.rejects(ensureRequiredStyle("sector"), /стили sector/);
  assert.equal(elements.length, 2);
  assert.ok(elements.every(e => !e.isConnected));
  await ensureRequiredStyle("sector");
  assert.equal(elements[2].tag, "link");
  assert.ok(elements[2].isConnected);
});

test("В исходной сборке картограф открывается без сетевого запроса CSS", async () => {
  const { ensureRequiredStyle } = await import("../module/helpers/lazy-css.mjs?sector-dev");
  await ensureRequiredStyle("sector");
});
