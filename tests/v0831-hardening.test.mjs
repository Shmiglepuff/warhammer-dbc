import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function walk(dir, exts, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, exts, out);
    else if (exts.some(ext => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

test("v0.8.31 Foundry v14 Cleanliness: zero unimported V1 Dialog calls & zero deprecated rollMode in draw/toMessage", () => {
  const mjsFiles = [path.join(ROOT, "warhammer-dbc.mjs"), ...walk(path.join(ROOT, "module"), [".mjs"])];
  const rawLegacyDialogs = [];
  for (const f of mjsFiles) {
    const txt = fs.readFileSync(f, "utf8");
    const usesDialog = /\b(?:new\s+Dialog|Dialog\.(?:confirm|prompt|wait))\s*\(/.test(txt);
    if (!usesDialog) continue;
    const importsBlock = (txt.match(/^import[\s\S]*?;$/gm) || []).join("\n");
    if (!/\bDialog\b/.test(importsBlock)) {
      rawLegacyDialogs.push(path.relative(ROOT, f));
    }
  }
  assert.deepEqual(rawLegacyDialogs, [], `Found files still calling global Foundry V1 Dialog: ${rawLegacyDialogs.join(", ")}`);

  const gmScreen = read("module/apps/gm-console/gm-screen.mjs");
  assert.match(gmScreen, /messageMode:\s*this\.tableWhisper\s*\?\s*"gm"\s*:\s*"public"/,
    "gm-screen.mjs RollTable.draw must use v14 messageMode when ChatMessage.applyMode exists");

  const poss = read("module/sheets/character/possession.mjs");
  assert.equal(/,\s*\{\s*rollMode\s*\}\s*\)/.test(poss), false,
    "possession.mjs roll.toMessage must not pass deprecated { rollMode } options object");

  const whDlg = read("module/helpers/dialog.mjs");
  assert.match(whDlg, /static async confirm\(\{[\s\S]{0,120}\brender\b/,
    "WhDialog.confirm must support optional render callback");
  assert.match(whDlg, /static async prompt\(\{[\s\S]{0,120}\brender\b/,
    "WhDialog.prompt must support optional render callback");
});

test("v0.8.31 Round 2 Visual & Theme Fixes: Horde, CharGen, Battle HQ, Xenos footer, Aeldari, Popover, Chat EDITOR i18n", () => {
  const hordeCss = read("styles/sheets/horde-sheet.css");
  assert.match(hordeCss, /\.hx-ring-core\s*\{[^}]*text-align:\s*center/i, "Horde ring core must center percentage label");
  assert.match(hordeCss, /\.hx-mag-pct\s*\{[^}]*max-width:\s*122px/i, "Horde readiness percentage must fit inside green ring");

  const actorsCss = read("styles/cog/cog-actors-reliquary.css");
  assert.match(actorsCss, /\.hx-head::after\s*\{[^}]*right:\s*192px/i, "Horde swarm emblem must not overlap status pill");
  assert.match(actorsCss, /\.star-system\s+\.shx-ph\s*>\s*span:not\(\.shx-addpost\)\s*\{[^}]*white-space:\s*nowrap/i,
    "Star System chart header must stay on one line");

  const chargenCss = read("styles/cog/cog-chargen.css");
  assert.match(chargenCss, /\.cg-training-choice\.wild\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/i,
    "CharGen Step IV wild specialization cards must use full width so selects never clip to 'Специ'");
  assert.match(chargenCss, /\.cg-training-slots\s*\{[^}]*minmax\(170px,\s*1fr\)/i,
    "CharGen Step IV specialization slots must stay >= 170px wide");

  const bhqCss = read("styles/ui/battle-hq.css");
  assert.match(bhqCss, /\.wh-battle-hq\s+\.bhq-grid\s+select\s*\{[\s\S]{0,420}background-image:\s*url\("data:image\/svg\+xml/i,
    "Battle HQ selects must render a visible dropdown chevron");

  const sheetRel = read("styles/cog/cog-sheet-reliquary.css");
  assert.match(sheetRel, /html:is\(\.wh-theme-aeldari,\s*\.wh-theme-drukhari,\s*\.wh-theme-haemonculi\)[\s\S]{0,180}bottom:\s*-11px\s*!important/i,
    "Xenos themes footer ticker must sit inside the bottom frame, not over skills");
  assert.match(sheetRel, /html\.wh-theme-harlequin[\s\S]{0,120}\.whc-footer\s*\{[\s\S]{0,180}bottom:\s*-11px\s*!important/i,
    "Harlequin footer ticker must sit inside the bottom frame");
  assert.match(sheetRel, /\.wh-fate-popover\s+\.dp-ip-main\s*\{[\s\S]{0,200}flex-wrap:\s*nowrap\s*!important/i,
    "Fate/Dead Might popover header must keep counter on row 1");
  assert.match(sheetRel, /html\.wh-theme-aeldari\s+\.application\.wh-cog\.wh-holo:is\(\.character,[\s\S]{0,360}border-left-width:\s*36px\s*!important/i,
    "Aeldari section headers must clear full 36px left diamond ornament");

  const appsRel = read("styles/cog/cog-apps-reliquary.css");
  assert.match(appsRel, /html\s+body\s+\.application\.wh-cog\.wh-cog:is\([^)]*\.wh-battle-hq[^)]*\)\s+\.window-content\s+select/i,
    "cog-apps-reliquary.css select chevron rule must beat rogue-trader.css .wh-cog.wh-cog.wh-holo specificity");

  const sectorRel = read("styles/cog/cog-sector-reliquary.css");
  assert.match(sectorRel, /#wh-sector\s+\.sx-search\s*\{[^}]*overflow:\s*hidden/i,
    "Sector Map .sx-search must contain its input without overlapping tabs");

  const navCss = read("styles/cog/cog-nav.css");
  assert.match(navCss, /html\.wh-theme-aeldari\s+\.wh-sd-techbar\s*\{/,
    "Aeldari Scene Nexus Auspex button must have dedicated spacing so text does not clip");

  const ru = JSON.parse(read("lang/ru.json"));
  const en = JSON.parse(read("lang/en.json"));
  for (const key of ["HorizontalRule", "InsertImage", "Link", "ClearFormatting", "SourceHTML"]) {
    assert.ok(ru.EDITOR?.[key], `lang/ru.json missing EDITOR.${key}`);
    assert.ok(en.EDITOR?.[key], `lang/en.json missing EDITOR.${key}`);
  }
});

test("v0.8.31 Eager Boot Lazy Splits & Player Permission Guards", () => {
  const mechHelper = read("module/helpers/mechanicum.mjs");
  assert.equal(/^import\s+[^;]*?mechanicum-arsenal\.mjs/m.test(mechHelper), false,
    "helpers/mechanicum.mjs must not statically import 176KB mechanicum-arsenal.mjs");

  const mechBoot = read("module/mechanicum/boot.mjs");
  assert.equal(/^import\s+[^;]*?mechanicum-servitors\.mjs/m.test(mechBoot), false,
    "mechanicum/boot.mjs must lazy-load mechanicum-servitors.mjs");

  const hackBoot = read("module/apps/hacking/boot.mjs");
  assert.equal(/^import\s+[^;]*?hacking-minigames\.mjs/m.test(hackBoot), false,
    "hacking/boot.mjs must lazy-load hacking-minigames.mjs");

  const daemonSheet = read("module/sheets/daemon-sheet.mjs");
  assert.equal(/^import\s+[^;]*?daemon-actions\.mjs/m.test(daemonSheet), false,
    "daemon-sheet.mjs must lazy-load daemon-actions.mjs");

  const chatAbil = read("module/hooks/chat-abilities.mjs");
  assert.equal(/^import\s+[^;]*?daemon-actions\.mjs/m.test(chatAbil), false,
    "chat-abilities.mjs must lazy-load daemon-actions.mjs");

  // Player/GM security & privacy invariants (verified live with non-GM AuditPlayer)
  const gmcBoot = read("module/apps/gm-console/boot.mjs");
  assert.match(gmcBoot, /users\?\.get\?\.\(senderId\)\?\.isGM/,
    "gm-console/boot.mjs must strictly verify senderId.isGM on broadcast socket channels");
  const sceneDock = read("module/apps/scene-dock.mjs");
  assert.match(sceneDock, /isGM\s*\?\s*rawTokens\.length\s*:\s*rawTokens\.filter\(t\s*=>\s*!t\?\.hidden\)\.length/,
    "scene-dock.mjs must hide hidden tokens from non-GM token counts");
  const battleHq = read("module/apps/battle-hq.mjs");
  assert.match(battleHq, /if\s*\(!game\.user\?\.isGM\)/,
    "battle-hq.mjs must gate GM-only roster/encounter actions on game.user.isGM");
  const bestiaryEng = read("module/apps/bestiary-engine.mjs");
  assert.match(bestiaryEng, /if\s*\(!game\.user\.isGM\)\s*throw/,
    "bestiary-engine.mjs must reject actor/horde creation from non-GMs");

  // Confirm GLB texture optimization kept total models dir comfortably below 145 MB
  const glbs = walk(path.join(ROOT, "assets", "sector", "models"), [".glb"]);
  const totalMb = glbs.reduce((s, f) => s + fs.statSync(f).size, 0) / 1048576;
  assert.ok(totalMb < 145, `Expected optimized GLB models < 145 MB, got ${totalMb.toFixed(1)} MB`);

  const manifest = JSON.parse(read("system.json"));
  assert.match(manifest.version, /^(?:0\.8\.(?:3[1-9]|[4-9]\d|\d{3,})|0\.(?:9|[1-9]\d+)\.\d+|[1-9]\d*\.\d+\.\d+)$/, `Expected semver >= 0.8.31, got ${manifest.version}`);
});
