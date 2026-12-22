// Journal flags may travel with every world update. Only the player's browser
// keeps its non-exportable decryption key. The User flag holds public SPKI only.
import { projectCampaign } from "./fields.mjs";
import { MAP_LIMITS } from "../workshop/data.mjs";

const NS = "warhammer-dbc";
const FIELD = "commorraghPublic";
const STORE = "readers";
const RSA = { name: "RSA-OAEP", hash: "SHA-256" };
const AES = { name: "AES-GCM", length: 256 };
const preparing = new Map(), personal = new Map();
const encoder = new TextEncoder();
const encode = value => encoder.encode(JSON.stringify(value));

function toBase64(bytes) {
  const view = new Uint8Array(bytes);
  let result = "";
  for (let i = 0; i < view.length; i += 8192) {
    result += String.fromCharCode(...view.subarray(i, i + 8192));
  }
  return btoa(result);
}

function fromBase64(encoded) {
  const raw = atob(encoded), bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// Large district maps contain many repeated schema keys. Compress before sealing
// to keep the two retained journal revisions small. Legacy v1 is plain JSON.
async function packView(view) {
  const bytes = encode(view);
  if (bytes.length > MAP_LIMITS.bytes) throw new Error("Слишком большая карта района.");
  if (bytes.length >= 65536 && globalThis.CompressionStream && globalThis.DecompressionStream) {
    const stream = new Blob([bytes]).stream().pipeThrough(new globalThis.CompressionStream("gzip"));
    const packed = await new Response(stream).arrayBuffer();
    if (packed.byteLength < bytes.length) return { version: 2, bytes: packed };
  }
  return { version: 1, bytes };
}

async function unpackView(bytes, version) {
  let stream = new Blob([bytes]).stream();
  if (version === 2) stream = stream.pipeThrough(new globalThis.DecompressionStream("gzip"));
  const reader = stream.getReader(), decoder = new TextDecoder();
  let json = "", size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return JSON.parse(json + decoder.decode());
    size += chunk.value.byteLength;
    if (size > MAP_LIMITS.bytes) {
      await reader.cancel();
      return null;
    }
    json += decoder.decode(chunk.value, {stream:true});
  }
}

function origin(user = globalThis.game?.user) {
  const world = globalThis.game?.world?.id;
  if (!world || !user?.id || user.isGM) return null;
  return [NS, FIELD, world, user.id];
}

function scope(stamp, user) {
  const owner = origin(user);
  return owner && stamp?.ref && stamp.rev ? [...owner, stamp.ref, stamp.rev] : null;
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NS + "-" + FIELD, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = req.onblocked = () => reject(new Error("Локальное хранилище недоступно."));
  });
}

// IndexedDB stores CryptoKey by structured clone, without an export to raw bytes.
// Atomic add also handles a second browser tab opening this world concurrently.
async function keyRecord(id, value) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, value ? "readwrite" : "readonly");
      const store = tx.objectStore(STORE);
      const req = value ? store.add(value, id) : store.get(id);
      tx.oncomplete = () => resolve(value ?? req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function provision(user, id) {
  let keys = await keyRecord(id);
  if (!keys) {
    const pair = await crypto.subtle.generateKey({
      ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1])
    }, false, ["wrapKey", "unwrapKey"]);
    const record = {
      public: toBase64(await crypto.subtle.exportKey("spki", pair.publicKey)),
      private: pair.privateKey
    };
    try {
      keys = await keyRecord(id, record);
    } catch (error) {
      if (error?.name !== "ConstraintError") throw error;
      keys = await keyRecord(id);
    }
  }
  if (!keys?.private || keys.private.extractable || JSON.stringify(origin()) !== id) return false;
  if (user.getFlag(NS, FIELD) !== keys.public) {
    await user.setFlag(NS, FIELD, keys.public);
  }
  return true;
}

/** Call on a player client before opening the map. Players without HTTPS or
 * storage still receive the ordinary public projection. Never block it on setup. */
export async function preparePersonal() {
  try {
    const who = origin();
    if (!who || !globalThis.crypto?.subtle || !globalThis.indexedDB) return false;
    const id = JSON.stringify(who);
    if (!preparing.has(id)) {
      preparing.set(id, provision(game.user, id).finally(() => preparing.delete(id)));
    }
    return await preparing.get(id);
  } catch {
    return false;
  }
}

/** Seal an already-projected player view with a fresh AES key per revision.
 * Where no registered reader exists, return null. Do not send a plaintext fallback. */
export async function encryptPersonal(user, visible, stamp) {
  try {
    const context = scope(stamp, user);
    if (!globalThis.game?.user?.isGM || !context || !visible || !globalThis.crypto?.subtle) return null;
    const spki = user.getFlag(NS, FIELD);
    if (!spki) return null;
    const recipient = await crypto.subtle.importKey("spki", fromBase64(spki), RSA, false, ["wrapKey"]);
    if (recipient.algorithm.modulusLength < 2048) return null;
    const key = await crypto.subtle.generateKey(AES, true, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = { name: AES.name, iv, additionalData: encode(context) };
    const filtered = projectCampaign(visible, { userId: user.id, worldTime:0 });
    const { bytes, version } = await packView(filtered);
    const ciphertext = await crypto.subtle.encrypt(cipher, key, bytes);
    const wrapped = await crypto.subtle.wrapKey("raw", key, recipient, RSA.name);
    return { version, wrapped: toBase64(wrapped), iv: toBase64(iv), ciphertext: toBase64(ciphertext) };
  } catch {
    return null;
  }
}

/** Open only the current reader's overlay. Never persist plaintext or a data key. */
export async function openPersonal(envelope, stamp) {
  try {
    const context = scope(stamp);
    if (!context || ![1, 2].includes(envelope?.version) || !globalThis.crypto?.subtle) return null;
    const id = JSON.stringify(origin());
    if (preparing.has(id)) await preparing.get(id);
    const keys = await keyRecord(id);
    if (!keys?.private || keys.private.extractable) return null;
    const key = await crypto.subtle.unwrapKey("raw", fromBase64(envelope.wrapped), keys.private,
      RSA.name, AES, false, ["decrypt"]);
    const bytes = await crypto.subtle.decrypt({
      name: AES.name, iv: fromBase64(envelope.iv), additionalData: encode(context)
    }, key, fromBase64(envelope.ciphertext));
    const view = await unpackView(bytes, envelope.version);
    if (view?.id !== "commorragh" || !Array.isArray(view.nodes) || !Array.isArray(view.links)) return null;
    const cacheId = JSON.stringify(context);
    if (JSON.stringify(scope(stamp)) !== cacheId) return null;
    personal.set(cacheId, view);
    if (personal.size > 12) personal.delete(personal.keys().next().value);
    return view;
  } catch {
    return null;
  }
}

/** The caller must display its public view when the requested revision is absent. */
export function getPersonal(stamp) {
  const context = scope(stamp);
  return context ? personal.get(JSON.stringify(context)) ?? null : null;
}
