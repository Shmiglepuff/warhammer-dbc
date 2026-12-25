import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  D, isRealGM, isGmView, isActorVisibleInCurrentView, isShipOwnedInCurrentView,
  setPlayerViewMode, editing
} from "../module/apps/sector/state-storage.mjs";
import { renderHead, renderOverlays, renderPlayerViewBanner } from "../module/apps/sector/map-chrome.mjs";
import { renderWebwayTopbar, renderDioramaTopbar } from "../module/apps/sector/webway/webway-inspector.mjs";
import { renderOverview } from "../module/apps/sector/webway/inspector/webway-entities.mjs";
import { projectWebwayView } from "../module/apps/sector/webway/webway-model.mjs";
import {
  bytesToBase64, base64ToBytes, encodeJpegPagesToPdf, saveFileDialogOrData, saveFileWithoutBlob
} from "../module/apps/pdf-writer.mjs";
import { buildCharacterPrintHtml } from "../module/apps/character-pdf-export.mjs";

const ROOT = process.cwd();

function withMockGlobals(overrides, fn) {
  const keys = Object.keys(overrides);
  const prev = {};
  for (const k of keys) {
    prev[k] = Object.prototype.hasOwnProperty.call(globalThis, k) ? globalThis[k] : Symbol.for("undef");
    globalThis[k] = overrides[k];
  }
  try {
    return fn();
  } finally {
    for (const k of keys) {
      if (prev[k] === Symbol.for("undef")) delete globalThis[k];
      else globalThis[k] = prev[k];
    }
  }
}

test("1. GM Player View state & permission helpers prevent Foundry GM testUserPermission short-circuit", () => {
  const prevAsPlayer = D.asPlayer;
  const prevEdit = D.edit;
  try {
    const gmUser = { id: "gm1", isGM: true };
    const plUser = { id: "pl1", isGM: false };
    const hiddenSys = {
      id: "sysHidden",
      ownership: { default: 0 },
      // В Foundry testUserPermission(gmUser, 2) ВСЕГДА возвращает true!
      testUserPermission: (u, lvl) => Boolean(u?.isGM || (0 >= lvl))
    };
    const publicSys = {
      id: "sysPublic",
      ownership: { default: 2 },
      testUserPermission: (u, lvl) => Boolean(u?.isGM || (2 >= lvl))
    };
    const sharedOnePlayerSys = {
      id: "sysShared",
      ownership: { default: 0, pl1: 2 },
      testUserPermission: (u, lvl) => Boolean(u?.isGM || ((u?.id === "pl1" ? 2 : 0) >= lvl))
    };
    const enemyShip = { id: "sh1", hasPlayerOwner: false, isOwner: true, ownership: { default: 0 } };
    const playerShip = { id: "sh2", hasPlayerOwner: true, isOwner: true, ownership: { default: 0, pl1: 3 } };

    withMockGlobals({
      CONST: { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } },
      game: { user: gmUser, users: [gmUser, plUser] }
    }, () => {
      setPlayerViewMode(false);
      D.edit = true;
      assert.equal(isRealGM(), true);
      assert.equal(isGmView(), true);
      assert.equal(editing(), true);
      assert.equal(isActorVisibleInCurrentView(hiddenSys, 2), true);
      assert.equal(isShipOwnedInCurrentView(enemyShip), true);

      // Включаем «Вид игрока»
      assert.equal(setPlayerViewMode(true), true);
      assert.equal(isRealGM(), true);
      assert.equal(isGmView(), false);
      assert.equal(D.edit, false, "Entering Player View must turn off edit mode");
      assert.equal(editing(), false);
      assert.equal(isActorVisibleInCurrentView(hiddenSys, 2), false, "Hidden system must NOT leak to GM in Player View");
      assert.equal(isActorVisibleInCurrentView(publicSys, 2), true, "Public system must stay visible");
      assert.equal(isActorVisibleInCurrentView(sharedOnePlayerSys, 2), true, "Player-shared system must stay visible");
      assert.equal(isShipOwnedInCurrentView(enemyShip), false, "Enemy ship must NOT look player-owned in Player View");
      assert.equal(isShipOwnedInCurrentView(playerShip), true, "Player ship must remain owned in Player View");
    });

    // Не-ГМ пользователь не может включить режим предпросмотра
    withMockGlobals({
      CONST: { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } },
      game: { user: plUser, users: [gmUser, plUser] }
    }, () => {
      assert.equal(setPlayerViewMode(true), false);
      assert.equal(isRealGM(), false);
      assert.equal(isGmView(), false);
    });
  } finally {
    D.asPlayer = prevAsPlayer;
    D.edit = prevEdit;
  }
});

test("2. Sector Map chrome & overlays expose GM-only Player View toggle, active banner, and hide GM controls when active", () => {
  const prevState = { asPlayer: D.asPlayer, tab: D.tab, layer: D.layer, edit: D.edit };
  try {
    const mockAtlas = { subsectors: [{ id: "s1", gmOnly: false }, { id: "s2", gmOnly: true }], webway: { enabled: true } };
    const ctx = {
      systems: [
        { id: "a", name: "Alpha", discovered: true, habitable: 1, prot: false, actor: { items: [] } },
        { id: "b", name: "Secret", discovered: false, habitable: 0, prot: false, actor: { items: [] } }
      ],
      A: mockAtlas,
      sectorName: "Сектор Тест",
      atlases: [{ id: "p", name: "Сектор Тест", gmOnly: true }],
      activeAtlasId: "p",
      activeMeta: { id: "p", name: "Сектор Тест", gmOnly: true }
    };
    const settings = { get: (_ns, k) => (k === "protectorateState" ? { enabled: false } : "") };

    withMockGlobals({ game: { user: { isGM: true }, settings } }, () => {
      D.tab = "map";
      D.layer = "sector";
      setPlayerViewMode(false);
      const headGm = renderHead(ctx);
      const ovGm = renderOverlays();
      assert.match(headGm, /data-act="toggle-player-view"/);
      assert.match(headGm, /data-act="edit-mode"/);
      assert.doesNotMatch(ovGm, /data-act="toggle-player-view"/, "Player View toggle must not be duplicated inside overlay strip");
      assert.doesNotMatch(ovGm, /data-act="edit-mode"/, "Edit button must not be duplicated inside overlay strip");
      assert.equal(renderPlayerViewBanner(ctx), "");

      setPlayerViewMode(true);
      const headPv = renderHead(ctx);
      const ovPv = renderOverlays();
      const banner = renderPlayerViewBanner(ctx);
      assert.match(headPv, /sx-pview-btn on/);
      assert.doesNotMatch(headPv, /data-act="edit-mode"/, "Edit button must hide in Player View");
      assert.doesNotMatch(headPv, /data-act="atlas-new"/, "New sector button must hide in Player View");
      assert.doesNotMatch(ovPv, /data-act="edit-mode"/, "Overlay edit button must hide in Player View");
      assert.match(banner, /Вид игрока/);
      assert.match(banner, /Сектор скрыт от игроков/);

      // Слой звёздной системы тоже получает кнопку переключения в шапке и прячет Конструктор/Редактор
      D.layer = "system";
      const sysHeadPv = renderHead(ctx);
      const sysOvPv = renderOverlays();
      assert.match(sysHeadPv, /data-act="toggle-player-view"/);
      assert.doesNotMatch(sysHeadPv, /data-act="edit-mode"/);
      assert.doesNotMatch(sysOvPv, /data-act="sys-open-generator"/);
      assert.doesNotMatch(sysOvPv, /data-act="edit-mode"/);
    });

    // Для обычного игрока кнопки «Вид игрока» нет
    withMockGlobals({ game: { user: { isGM: false }, settings } }, () => {
      D.tab = "map";
      D.layer = "sector";
      D.asPlayer = false;
      assert.doesNotMatch(renderHead(ctx), /toggle-player-view/);
      assert.doesNotMatch(renderOverlays(), /toggle-player-view/);
      assert.equal(renderPlayerViewBanner(ctx), "");
    });
  } finally {
    Object.assign(D, prevState);
  }
});

test("3. Webway Level 1, Level 2 Diorama, and Overview hide all GM controls & secrets when asPlayer is active", () => {
  const W = {
    enabled: false,
    nodes: [
      { id: "n1", name: "Врата", kind: "webwayGate", stability: "stable", revealed: true, gmOnly: false },
      { id: "n2", name: "Секрет ГМа", kind: "hub", stability: "stable", revealed: false, gmOnly: true },
      { id: "n3", name: "Ловушка", kind: "deadEnd", deadEnd: true, stability: "breached", revealed: false, gmOnly: false }
    ],
    edges: [
      { id: "e1", a: "n1", b: "n3", widthClass: "medium", stability: "stable", revealed: true, isNexusLink: false },
      { id: "e2", a: "n1", b: "n2", widthClass: "giant", stability: "stable", revealed: false, isNexusLink: true }
    ],
    zones: [{ id: "z1", name: "Тайная зона", kind: "breached", gmOnly: true, revealed: false }]
  };

  const viewPv = projectWebwayView(W, { isGM: true, asPlayer: true });
  assert.ok(!viewPv.nodes.some(n => n.id === "n2"), "gmOnly node must be hidden in Player View");
  assert.ok(!viewPv.edges.some(e => e.id === "e2"), "Unrevealed nexus link must be hidden in Player View");
  assert.equal(viewPv.zones.length, 0, "gmOnly zone must be hidden in Player View");

  const topGm = renderWebwayTopbar({ W, view: viewPv, isGM: true, uiState: { asPlayer: false, editMode: true }, undoLen: 1, redoLen: 0 });
  assert.match(topGm, /data-wwact="toggle-as-player"/);
  assert.match(topGm, /data-wwact="open-generator"/);
  assert.match(topGm, /data-wwact="export-json"/);

  const topPv = renderWebwayTopbar({ W, view: viewPv, isGM: true, uiState: { asPlayer: true, editMode: true }, undoLen: 1, redoLen: 0 });
  assert.match(topPv, /ww-pview-btn is-on is-pview-on/);
  assert.doesNotMatch(topPv, /data-wwact="open-generator"/);
  assert.doesNotMatch(topPv, /data-wwact="toggle-edit-mode"/);
  assert.doesNotMatch(topPv, /data-wwact="toggle-enabled"/);
  assert.doesNotMatch(topPv, /data-wwact="export-json"/);

  const dioPv = renderDioramaTopbar({ data: { title: "Комморраг", nodes: [], links: [] }, isGM: true, uiState: { asPlayer: true }, undoLen: 2, redoLen: 1 });
  assert.match(dioPv, /ww-pview-btn is-on is-pview-on/);
  assert.doesNotMatch(dioPv, /data-wwact="diorama-open-generator"/);
  assert.doesNotMatch(dioPv, /data-wwact="undo"/);

  const ovPv = renderOverview({ W: { ...W, nodes: [] }, view: { nodes: [], edges: [], zones: [] }, isGM: true, showAll: false, ctx: { sectorName: "Сектор" }, uiState: {} });
  assert.doesNotMatch(ovPv, /data-wwact="open-generator"/, "Overview must NOT leak generator button in Player View");
  assert.doesNotMatch(ovPv, /data-wwact="export-json"/, "Overview must NOT leak JSON export button in Player View");
});

test("4. Pure-JS PDF 1.4 writer encodes valid multi-page binary with exact xref offsets and zero blob URLs", () => {
  // Base64 round-trip for edge padding lengths (0, 1, 2, 3, and 40KB binary)
  for (const len of [0, 1, 2, 3, 17, 40963]) {
    const src = new Uint8Array(len);
    for (let i = 0; i < len; i++) src[i] = (i * 131 + 17) & 0xff;
    const dec = base64ToBytes(bytesToBase64(src));
    assert.deepEqual(dec, src, `Base64 round-trip mismatch for length ${len}`);
  }

  // Minimal synthetic JPEG payloads for 2 A4 pages
  const fakeJpg1 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const fakeJpg2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
  const pdfBytes = encodeJpegPagesToPdf([
    { jpegBytes: fakeJpg1, widthPx: 1240, heightPx: 1754 },
    { jpegBytes: fakeJpg2, widthPx: 1240, heightPx: 1754 }
  ]);
  const pdfLatin = Buffer.from(pdfBytes).toString("latin1");

  assert.ok(pdfLatin.startsWith("%PDF-1.4\n"), "Must start with %PDF-1.4 header");
  assert.ok(pdfLatin.includes("/Type /Catalog /Pages 2 0 R"));
  assert.ok(pdfLatin.includes("/Type /Pages /Kids [3 0 R 6 0 R] /Count 2"));
  assert.ok(pdfLatin.includes("/MediaBox [0 0 595.28 841.89]"));
  assert.ok(pdfLatin.includes("/Filter /DCTDecode /Length 12"));
  assert.ok(pdfLatin.includes("/Filter /DCTDecode /Length 14"));
  assert.ok(pdfLatin.trimEnd().endsWith("%%EOF"));

  // Проверяем точность каждого байтового смещения в таблице xref!
  const startxrefMatch = pdfLatin.match(/startxref\n(\d+)\n%%EOF/);
  assert.ok(startxrefMatch, "Must have valid startxref");
  const xrefPos = Number(startxrefMatch[1]);
  assert.equal(pdfLatin.slice(xrefPos, xrefPos + 5), "xref\n");
  const xrefLines = pdfLatin.slice(xrefPos).split("\n").slice(3, 11);
  assert.equal(xrefLines.length, 8, "2-page PDF must have 8 numbered objects");
  xrefLines.forEach((ln, idx) => {
    const objId = idx + 1;
    const off = Number(ln.slice(0, 10));
    assert.equal(pdfLatin.slice(off, off + `${objId} 0 obj`.length), `${objId} 0 obj`, `xref offset for obj ${objId} must be exact`);
  });

  // Проверяем saveFileWithoutBlob на моке DOM: data: URI, никаких blob: URL!
  let clickedAnchor = null;
  withMockGlobals({
    MouseEvent: class MockMouseEvent { constructor(t) { this.type = t; } },
    document: {
      body: { appendChild: () => {} },
      createElement: () => ({
        style: {},
        dispatchEvent: () => { clickedAnchor = true; },
        click: () => { clickedAnchor = true; },
        remove: () => {}
      })
    }
  }, () => {
    let created = null;
    globalThis.document.createElement = () => {
      created = {
        style: {},
        dispatchEvent: () => { clickedAnchor = created; },
        click: () => { clickedAnchor = created; },
        remove: () => {}
      };
      return created;
    };
    const ok = saveFileWithoutBlob(pdfBytes, "application/pdf", "Инквизитор-dossier.pdf");
    assert.equal(ok, true);
    assert.ok(clickedAnchor, "Anchor must be clicked");
    assert.equal(clickedAnchor.download, "Инквизитор-dossier.pdf");
    assert.ok(clickedAnchor.href.startsWith("data:application/pdf;base64,"), "Must use data:application/pdf URI, NEVER blob:");
    assert.ok(!clickedAnchor.href.startsWith("blob:"));
    assert.deepEqual(base64ToBytes(clickedAnchor.href), pdfBytes);
  });

  // Гарантия отсутствия URL.createObjectURL / blob: во всём PDF-экспорте и сгенерированном HTML
  for (const rel of [
    "module/apps/character-pdf-export.mjs",
    "module/apps/character-pdf-canvas.mjs",
    "module/apps/pdf-writer.mjs"
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.doesNotMatch(src, /createObjectURL\s*\(/, `${rel} must NOT call URL.createObjectURL`);
    assert.doesNotMatch(src, /new\s+Blob\s*\(/, `${rel} must NOT create Blob download URLs`);
  }
  const htmlOut = buildCharacterPrintHtml({ name: "Адепт", type: "character", system: {}, items: [] });
  assert.doesNotMatch(htmlOut, /createObjectURL/, "Generated print HTML must NOT use URL.createObjectURL");
  assert.match(htmlOut, /data:text\/html;charset=utf-8,/);
});

test("5. saveFileDialogOrData uses native showSaveFilePicker first, handles cancel, and guards Chromium 2MB data: URL cap", async () => {
  const sample = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
  let writtenBytes = null;
  let closed = false;

  // 1. showSaveFilePicker happy path
  const prevDoc = globalThis.document;
  const prevPicker = globalThis.showSaveFilePicker;
  const prevMouse = globalThis.MouseEvent;
  try {
    globalThis.document = { body: { appendChild: () => {} }, createElement: () => ({ style: {}, dispatchEvent: () => {}, click: () => {}, remove: () => {} }) };
    globalThis.MouseEvent = class { constructor(t) { this.type = t; } };
    globalThis.showSaveFilePicker = async (opts) => ({
      name: opts.suggestedName,
      createWritable: async () => ({
        write: async (b) => { writtenBytes = b; },
        close: async () => { closed = true; }
      })
    });
    const resOk = await saveFileDialogOrData(sample, "application/pdf", "test-doombc.pdf");
    assert.equal(resOk.ok, true);
    assert.equal(resOk.method, "picker");
    assert.deepEqual(writtenBytes, sample);
    assert.equal(closed, true);

    // 2. User cancelled Save dialog -> cancelled=true, ok=false
    globalThis.showSaveFilePicker = async () => { const e = new Error("abort"); e.name = "AbortError"; throw e; };
    const resCancel = await saveFileDialogOrData(sample, "application/pdf", "test-doombc.pdf");
    assert.equal(resCancel.ok, false);
    assert.equal(resCancel.cancelled, true);

    // 3. No picker -> data: URL works under 1.4 MB and flags tooLargeForDataUrl above 1.4 MB
    delete globalThis.showSaveFilePicker;
    const resSmall = await saveFileDialogOrData(sample, "application/pdf", "small.pdf");
    assert.equal(resSmall.ok, true);
    assert.equal(resSmall.method, "data");

    const huge = new Uint8Array(1_500_000);
    const resHuge = await saveFileDialogOrData(huge, "application/pdf", "huge.pdf");
    assert.equal(resHuge.ok, false);
    assert.equal(resHuge.tooLargeForDataUrl, true);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevPicker === undefined) delete globalThis.showSaveFilePicker; else globalThis.showSaveFilePicker = prevPicker;
    if (prevMouse === undefined) delete globalThis.MouseEvent; else globalThis.MouseEvent = prevMouse;
  }
});
