// module/apps/gm-console/cards.mjs
// Единый фасад отправки карточек Пульта ведущего в чат (анти-спойлер hiddenName + стили Reliquary).

import { SYS, esc, safeImg, renderTemplate, applyMessageModeData } from "./util.mjs";
import { resolveActor } from "./sockets.mjs";

export function hiddenAliasOf(ref) {
  if (!ref || typeof ref !== "object") return "";
  const direct = String(ref.getFlag?.(SYS, "hiddenName") || ref.flags?.[SYS]?.hiddenName || "").trim();
  if (direct) return direct;
  const tokDoc = ref.tokenUuid ? globalThis.fromUuidSync?.(ref.tokenUuid) : null;
  const tokAlias = String(tokDoc?.getFlag?.(SYS, "hiddenName") || tokDoc?.actor?.getFlag?.(SYS, "hiddenName") || "").trim();
  if (tokAlias) return tokAlias;
  const act = resolveActor(ref.actorUuid || ref.uuid || "");
  return String(act?.getFlag?.(SYS, "hiddenName") || "").trim();
}

export function displayNameFor(actor, { forGM = false } = {}) {
  if (!actor) return "";
  if (forGM) return actor.name || "";
  const alias = hiddenAliasOf(actor);
  return alias || actor.name || "";
}

function maskedSpeaker(actor, speaker) {
  if (speaker) return speaker;
  const sp = globalThis.ChatMessage?.getSpeaker?.({ actor }) || { alias: actor?.name || "Пульт Ведущего" };
  const alias = hiddenAliasOf(actor);
  if (alias) sp.alias = alias;
  return sp;
}

/**
 * Простая HTML-карточка в стиле warhammer-dbc Reliquary.
 */
export function postSimpleCard(actor, title, bodyHtml, {
  subtitle = "", icon = "", img = "", cls = "", rolls, flags, messageMode, speaker
} = {}) {
  const alias = hiddenAliasOf(actor);
  const real = actor?.name || "";
  const safeTitle = alias && real && String(title).includes(real) ? String(title).split(real).join(alias) : String(title ?? "");
  const safeSub = alias && real && String(subtitle).includes(real) ? String(subtitle).split(real).join(alias) : String(subtitle ?? "");
  const glyph = img
    ? `<img class="gmc-card-img" src="${esc(safeImg(img))}" alt="">`
    : (icon ? `<span class="gmc-card-ico"><i class="${esc(icon)}" aria-hidden="true"></i></span>` : "");

  const content = `<div class="wh-roll-result gmc-card ${esc(cls)}">`
    + `<header class="gmc-card-head">${glyph}`
    + `<div class="gmc-card-ident"><span class="gmc-card-title">${esc(safeTitle)}</span>`
    + `${safeSub ? `<span class="gmc-card-sub">${esc(safeSub)}</span>` : ""}</div></header>`
    + `<div class="gmc-card-body">${bodyHtml}</div></div>`;

  const msgData = applyMessageModeData({
    speaker: maskedSpeaker(actor, speaker),
    content,
    rolls,
    flags: flags ? { [SYS]: flags } : undefined
  }, messageMode);

  return globalThis.ChatMessage.create(msgData);
}

/**
 * Шаблонная карточка из .hbs-файла.
 */
export async function postTemplateCard({ template, data, actor = null, flags = {}, rolls, messageMode, speaker }) {
  const renderTpl = globalThis.foundry?.applications?.handlebars?.renderTemplate ?? globalThis.renderTemplate;
  const content = await renderTpl(template, data);
  const msgData = applyMessageModeData({
    speaker: maskedSpeaker(actor, speaker),
    content,
    rolls,
    flags: { [SYS]: flags }
  }, messageMode);
  return globalThis.ChatMessage.create(msgData);
}

/** Унифицированная отправка карточки. */
export function postCard(first, title, body, opts) {
  if (first && typeof first === "object" && !first.documentName && typeof title === "undefined") {
    if (first.template) return postTemplateCard(first);
    if (first.card) {
      const c = first.card;
      const html = Array.isArray(c.lines)
        ? c.lines.map(l => `<p>${esc(l)}</p>`).join("")
        : String(c.body ?? "");
      return postSimpleCard(first.actor ?? null, c.title ?? "", html, {
        subtitle: c.subtitle ?? "",
        icon: c.icon ?? "",
        img: c.img ?? "",
        cls: c.cls ?? first.cls ?? "",
        rolls: first.rolls,
        flags: first.flags,
        messageMode: first.messageMode,
        speaker: first.speaker
      });
    }
    if (typeof first.content === "string") {
      const msgData = applyMessageModeData({
        speaker: maskedSpeaker(first.actor ?? null, first.speaker),
        content: first.content,
        rolls: first.rolls,
        flags: first.flags ? { [SYS]: first.flags } : undefined
      }, first.messageMode);
      if (first.whisper) msgData.whisper = first.whisper;
      return globalThis.ChatMessage.create(msgData);
    }
  }
  return postSimpleCard(first, title, body, opts);
}
