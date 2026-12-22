import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { runBloomComposite, disposeBloomFbos, detailedModel, drawWebwayAsset } from "../module/apps/sector/webway/webgl/webgl-passes.mjs";
import { WebwayDioramaWebGL } from "../module/apps/sector/webway/webway-diorama-webgl.mjs";
import { buildCorridorBuffers } from "../module/apps/sector/webway/webgl/webgl-geometry.mjs";
import { projectNode, layoutLabels } from "../module/apps/sector/webway/overlay/node-labels.mjs";
import { hitTestWebway3D, rectsOverlap } from "../module/apps/sector/webway/overlay/overlay-widgets.mjs";
import { renderHead } from "../module/apps/sector/map-chrome.mjs";
import { D } from "../module/apps/sector/state-storage.mjs";
import { renderRouteSteps, renderWebwayTopbar } from "../module/apps/sector/webway/webway-inspector.mjs";
import { projectWebwayView } from "../module/apps/sector/webway/webway-model.mjs";
import { activeModeBannerHtml } from "../module/apps/sector/webway/controller/controller-hud.mjs";
import { ST } from "../module/apps/sector/webway/controller/controller-state.mjs";

describe("Возврат из Паутины в сектор", () => {
  for (const isGM of [false, true]) {
    it(`Переход в Комморраг не включает режим города в верхней панели (${isGM ? "ГМ" : "игрок"})`, t => {
      const previous = { game: globalThis.game, tab: D.tab };
      t.after(() => {
        if (previous.game === undefined) delete globalThis.game;
        else globalThis.game = previous.game;
        D.tab = previous.tab;
      });
      globalThis.game = { user: { isGM }, settings: { get: () => "" } };
      const webway = { nodes: [{ id: "gate" }], edges: [] };
      const ctx = { sectorName: "Сектор", systems: [], A: { subsectors: [], webway } };
      D.tab = "webway";
      const topbar = renderWebwayTopbar({ W: webway, view: webway, isGM, uiState: {} });
      assert.match(topbar, /data-wwact="enter-commorragh"/);
      // The city state belongs only to the open diorama. A descendant with this
      // class used to match the fullscreen :has() rule and hide the entire header.
      assert.doesNotMatch(topbar, /\bis-commorragh\b/);
      assert.match(renderHead(ctx), /data-tab="map"[^>]*>.*К сектору<\/a>/);
      D.tab = "map";
      assert.match(renderHead(ctx), /data-tab="map"[^>]*>.*Карта<\/a>/);
    });
  }
});

describe("Паутина и диорамы — WebGL2", () => {
  it("releases diorama resources on every exit and the shared canvas only when removed", () => {
    let lost = false;
    const gl = {
      getExtension: name => name === "WEBGL_lose_context" ? { loseContext: () => { lost = true; } } : null,
      deleteTexture: texture => released.push(texture)
    };
    const released = [];
    const canvas = { getContext: () => lost ? null : gl };
    const visit = i => Object.assign(Object.create(WebwayDioramaWebGL.prototype), {
      canvas, gl: canvas.getContext("webgl2"), ok: true, _panorama: i, _clearSceneMeshes() {}
    });
    const first = visit(1);
    first.dispose();
    assert.equal(first.ok, false);
    assert.deepEqual(released, [1]);
    const second = visit(2);
    assert.equal(second.gl, gl);
    second.dispose({ releaseContext: true });
    assert.equal(lost, true);
    assert.deepEqual(released, [1, 2]);
  });

  it("LOD удерживает детализацию на границе и использует загруженный резерв", () => {
    assert.equal(detailedModel(100, false), true);
    assert.equal(detailedModel(85, true), true);
    assert.equal(detailedModel(85, false), false);
    assert.equal(detailedModel(70, true), false);
    const loading = [], frames = [];
    const glb = {
      isReady: url => url === "hero",
      isFailed: url => url === "lod",
      ensureLoaded: url => loading.push(url),
      draw: url => { frames.push(url); return true; }
    };
    assert.ok(drawWebwayAsset(glb, {}, {}, {}, "lod", "hero", false));
    assert.deepEqual(frames, ["hero"]);
    glb.isReady = url => url === "lod";
    glb.isFailed = () => false;
    assert.ok(drawWebwayAsset(glb, {}, {}, {}, "lod", "hero", true));
    assert.deepEqual(frames, ["hero", "lod"]);
    assert.equal(loading.at(-1), "hero");
  });

  for (const msaa of [false, true]) {
    it("два кадра bloom без повторной выборки из цели записи, MSAA " + msaa, () => {
      const texture = [null, null], released = [], draws = [];
      let active = 0, target = null, read = null, blits = 0;
      const gl = {
        FRAMEBUFFER: 1, DRAW_FRAMEBUFFER: 2, READ_FRAMEBUFFER: 3, TEXTURE0: 0, TEXTURE1: 1,
        activeTexture(unit) { active = unit; },
        bindTexture(_type, tex) { texture[active] = tex; },
        bindFramebuffer(type, fbo) {
          if (type !== this.READ_FRAMEBUFFER) target = fbo;
          if (type !== this.DRAW_FRAMEBUFFER) read = fbo;
        },
        blitFramebuffer() {
          assert.equal(read, "ms");
          assert.equal(target, "scene");
          blits++;
        },
        drawArrays() {
          if (target) assert.ok(!texture.includes(target), "feedback loop");
          draws.push(target);
        },
        disable() {}, bindVertexArray() {}, viewport() {}, useProgram() {},
        uniform1i() {}, uniform2f() {}, uniform1f() {},
        deleteFramebuffer(x) { released.push(x); },
        deleteTexture(x) { released.push(x); },
        deleteRenderbuffer(x) { released.push(x); }
      };
      const program = { u: {} };
      const renderer = {
        _msaa: msaa ? { fbo: "ms", color: "color", depth: "depth" } : null,
        _sceneFbo: "scene", _sceneTex: "scene", _sceneDepth: "sceneDepth",
        _bloomFboA: "a", _bloomTexA: "a", _bloomFboB: "b", _bloomTexB: "b",
        progs: { bEx: program, bBl: program, bCm: program }
      };
      for (let frame = 0; frame < 2; frame++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, msaa ? "ms" : "scene");
        gl.drawArrays();
        runBloomComposite(renderer, gl, 960, 720);
        assert.equal(target, null);
        assert.equal(active, gl.TEXTURE0);
        assert.deepEqual(texture, [null, null]);
        assert.deepEqual(draws.slice(-6), ["a", "b", "a", "b", "a", null]);
      }
      assert.equal(blits, msaa ? 2 : 0);
      disposeBloomFbos(renderer, gl);
      disposeBloomFbos(renderer, gl);
      assert.equal(released.length, msaa ? 10 : 7);
    });
  }

  it("анимация пути идёт по направлению шага, включая обратный проход по той же дуге", () => {
    const nodes = [{ id: "a", x: 100, y: 120, z: 0 }, { id: "b", x: 550, y: 330, z: 42 }];
    const edges = [{ id: "e", a: "a", b: "b", widthClass: "narrow", bend: 30, stability: "stable" }];
    const W = { width: 1000, height: 800, nodes, edges, zones: [] };
    const build = pathNodes => buildCorridorBuffers(W, W, { pathSet: new Set(["e"]), pathNodes });
    const direct = build(["a", "b"]), reverse = build(["b", "a"]);
    assert.ok(direct.sparkCount > 0);
    assert.deepEqual(direct.sparks.slice(0, 3), reverse.sparks.slice(6, 9));
    assert.deepEqual(direct.sparks.slice(6, 9), reverse.sparks.slice(0, 3));
    assert.deepEqual(direct.sparks.slice(3, 6), reverse.sparks.slice(3, 6));
    assert.equal(direct.sparks[12], 4);
    assert.deepEqual(edges[0].a, "a");
  });
});

describe("Паутина — общие подписи карты, схемы и досье", () => {
  const ctx = { measureText(text) { return { width: text.length * 7 }; } };
  const nodes = Array.from({ length: 6 }, (_, i) => ({
    id: "n" + i, name: "Переход " + i, kind: "webwayGate", revealed: true
  }));
  const path = { nodeIds: nodes.map(n => n.id) };
  const project = state => nodes.map((n, i) => projectNode(n, {
    x: 112 + 80 * i, y: 151 + i % 2 * 33, depth: 100
  }, 10, state));

  it("все шаги помещаются, не пересекаются и не смещаются под курсором", () => {
    const state = { pathResult: path };
    const hud = { x1: 0, y1: 0, x2: 680, y2: 76 };
    const ops = layoutLabels(ctx, project(state), 680, 460, state, [hud], false);
    assert.equal(ops.length, nodes.length);
    for (const { box, it } of ops) {
      assert.ok(!rectsOverlap(box, hud));
      assert.ok(box.x1 > 0 && box.x2 < 680 && box.y1 > 0 && box.y2 < 460);
      assert.ok(!ops.some(other => other.box !== box && rectsOverlap(box, other.box)));
      const hit = hitTestWebway3D(box.x1 + 8, box.y1 + 8, {}, {}, { nodes }, [box]);
      assert.equal(hit.id, it.n.id);
    }
    const focus = { ...state, hover: { kind: "node", id: ops[2].it.n.id } };
    const highlighted = layoutLabels(ctx, project(focus), 680, 460, focus, [hud], false);
    assert.deepEqual(highlighted[0].box, ops[2].box);
  });

  it("отключение подписей оставляет только наведение и не раскрывает тупик", () => {
    const state = { pathResult: path, layers: { labels: false }, hover: { kind: "node", id: "n0" } };
    const items = project(state);
    assert.equal(layoutLabels(ctx, items, 680, 460, state, [], true).length, 1);
    items[0].n = { ...items[0].n, _maskedDeadEnd: true };
    assert.deepEqual(layoutLabels(ctx, items, 680, 460, state, [], true), []);
  });

  it("вид игрока скрывает реальные названия тупиков и исключает отсутствующие шаги", () => {
    const previous = { ...ST };
    try {
      const raw = {
        nodes: [{ ...nodes[0], deadEnd: true, name: "СЕКРЕТ" }, { ...nodes[1], name: "A & B" }],
        edges: [{ id: "e", a: "n0", b: "n1", widthClass: "giant", stability: "breached", revealed: true }],
        zones: []
      };
      const view = projectWebwayView(raw, { isGM: true, asPlayer: true });
      Object.assign(ST, {
        pathMode: true, pathWidth: "narrow", pathFrom: "n0", pathTo: "n1", asPlayer: true,
        pathResult: { nodeIds: ["n0", "n1"], edgeIds: ["e"], hops: 1, breachedCount: 1 }
      });
      const html = renderRouteSteps(view, ST) + activeModeBannerHtml(raw, true, view);
      assert.doesNotMatch(html, /СЕКРЕТ/);
      assert.match(html, /Неизведанный проход/);
      assert.match(html, /A &amp; B/);
      assert.match(html, /is-breached/);
      assert.equal(renderRouteSteps({ ...view, edges: [] }, ST), "");
    } finally { Object.assign(ST, previous); }
  });
});
