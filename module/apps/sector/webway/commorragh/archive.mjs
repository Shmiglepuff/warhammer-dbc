// The world setting is synchronised to players. Only put a public projection there.
// Each snapshot travels with a revision; until publication succeeds the old one remains readable.
import { preparePersonal, encryptPersonal, getPersonal, openPersonal } from "./personal.mjs";
import { projectCampaign } from "./fields.mjs";
import { normalizeDioramaData } from "../webway-diorama-data.mjs";
import { checkProjectSize, validateMaps } from "../workshop/data.mjs";
const NS = "warhammer-dbc", FIELD = "commorraghArchive";
const packId = "world.dbc-commorragh";
const packOwnership = {PLAYER:"NONE", TRUSTED:"NONE", ASSISTANT:"OWNER", GAMEMASTER:"OWNER"};
const cache = new Map(), pending = new Map();
function assertPrivate(pack) {
  if (!pack || pack.documentName !== "JournalEntry" || ["PLAYER","TRUSTED"].some(role => pack.ownership[role] !== "NONE")) {
    throw new Error("Проверьте права на компендиум «Комморра». Он предназначен только для ведущей.");
  }
  return pack;
}
async function vault() {
  let pack = game.packs.get(packId);
  if (!pack) {
    const Collection = foundry.documents.collections.CompendiumCollection;
    pack = await Collection.createCompendium({name:"dbc-commorragh", type:"JournalEntry",label:"Комморра • Карты ведущей",ownership:packOwnership});
    await pack.configure({ownership:packOwnership,locked:false});
  }
  return assertPrivate(pack);
}
const archive = entry => entry?.getFlag?.(NS, FIELD);
const snapshotFor = (ledger, rev) => [ledger?.current, ledger?.previous].find(x => x && x.rev === rev);
const revision = () => foundry.utils.randomID(16);
const conflict = () => new Error("Состояние города изменилось. Обновите карту перед записью.");
const personalDoc=stamp=>game.journal.find(e => {
  const ledger = archive(e);
  return ledger?.ref === stamp.ref && ledger?.reader === game.user.id;
});
export function primeCity(W, refresh) {
  const stamp = W?.dioramas?.commorragh?.campaign;
  if (!globalThis.game?.user) return;
  if (!game.user.isGM) {
    if (!stamp?.ref || getPersonal(stamp)) return;
    const ledger=archive(personalDoc(stamp));
    const envelope = snapshotFor(ledger, stamp.rev)?.map;
    if(envelope) return preparePersonal().then(ok=>ok && openPersonal(envelope,stamp)).then(map=>{if(map)refresh?.();});
    return;
  }
  if (!stamp?.ref) return;
  const cached = cache.get(stamp.ref);
  if (snapshotFor(archive(cached), stamp.rev)) return;
  const k = stamp.ref + "/" + stamp.rev;
  if (pending.has(k)) return pending.get(k);
  const p = (async()=>{
    const pack = assertPrivate(game.packs.get(packId));
    const [doc] = await pack.getDocuments({_id:stamp.ref});
    if (doc && doc.id === stamp.ref) {
      cache.set(stamp.ref,doc);
      if (snapshotFor(archive(doc), stamp.rev)) refresh?.();
      else throw conflict();
    } else throw new Error("Полный проект Комморры отсутствует в компендиуме.");
  })().catch(e=>{ui.notifications?.warn(e.message);}).finally(()=>pending.delete(k));
  pending.set(k,p);
  return p;
}
export function loadCity(W) {
  const d = W?.dioramas?.commorragh, stamp = d?.campaign;
  if (!stamp?.ref || !globalThis.game?.journal) return W;
  if(!game.user.isGM){
    const map=getPersonal(stamp);
    if(map) W.dioramas.commorragh=normalizeDioramaData(map,"commorragh");
    return W;
  }
  const entry = cache.get(stamp.ref);
  const doc = archive(entry);
  const snapshot = snapshotFor(doc, stamp.rev);
  if (snapshot?.map && doc?.reader === "gm") {
    const full = normalizeDioramaData(snapshot.map, "commorragh");
    Object.assign(full.campaign, {ref:stamp.ref, rev:stamp.rev});
    W.dioramas.commorragh = full;
  }
  return W;
}
async function stage(entry, name, reader, ref, rev, prior, map) {
  const ledger = archive(entry);
  const previous = snapshotFor(ledger, prior) ?? null;
  if (entry && reader === "gm" && (!previous || ledger?.reader !== "gm")) throw conflict();
  const next = {ref, reader, current:{rev,map}, previous};
  const permission = {default:0};
  if (reader !== "gm") permission[reader] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
  if (!entry) {
    const pack = reader === "gm" ? await vault() : null;
    return await foundry.documents.JournalEntry.create({name,ownership:permission,flags:{[NS]:{[FIELD]:next}}},{renderSheet:false,pack:pack?.collection});
  }
  // Foundry may have evicted a long-open compendium entry. The document
  // returned by update is authoritative even when the previous instance survives.
  const updated=await entry.update({["flags."+NS+"."+FIELD]:next,ownership:permission},{recursive:false,render:false});
  return updated??entry;
}
export async function publishCity(clean, existing, atlasId, force=false) {
  const map = clean.dioramas?.commorragh;
  if (!map || !globalThis.game?.journal || !game.user?.isGM) return;
  checkProjectSize(map);
  for (const node of map.nodes) if (node.districtMaps?.length) validateMaps(node.districtMaps);
  let prior = existing?.campaign;
  if (prior?.ref && !cache.has(prior.ref)) {
    await primeCity({dioramas:{commorragh:existing}});
    // An explicit confirmed GM file is the only recovery path when the compendium was lost.
    if (!cache.has(prior.ref) && force === "restore") prior = null;
  }
  let parent = prior?.ref ? cache.get(prior.ref) : null;
  if (prior?.ref) {
    const pack=assertPrivate(game.packs.get(packId));
    if(parent&&typeof pack.getDocument==="function"&&pack.get?.(prior.ref)!==parent){
      parent=await pack.getDocument(prior.ref);
      if(parent?.id!==prior.ref||!snapshotFor(archive(parent),prior.rev))throw conflict();
      cache.set(prior.ref,parent);
    }
  }
  if (prior?.ref && (!parent || archive(parent)?.reader !== "gm")) {
    throw new Error("Журнал ведущей недоступен. Откройте полный проект из резервной копии.");
  }
  if (!force && parent && JSON.stringify(loadCity({dioramas:{commorragh:existing}}).dioramas.commorragh) === JSON.stringify(map)) {
    clean.dioramas.commorragh = existing;
    return;
  }
  const rev = revision();
  const payload = structuredClone(map);
  delete payload.campaign.ref;
  delete payload.campaign.rev;
  const doc = await stage(parent, "Комморра • "+atlasId+" • Ведущая","gm","",rev,prior?.rev,payload);
  const ref = doc.id;
  cache.set(ref,doc);
  const published = projectCampaign(payload,{worldTime:0});
  const readers = new Set();
  function collect(row) {
    for (const id of row.knownTo ?? []) readers.add(id);
  }
  for (const node of payload.nodes) {
    collect(node);
    for (const district of node.districtMaps ?? []) {
      collect(district);
      district.nodes.forEach(collect);
      district.links.forEach(collect);
    }
  }
  payload.links.forEach(collect);
  for (const user of game.users) {
    if (user.isGM) continue;
    const old = game.journal.find(e => {
      const holder = archive(e);
      return holder?.reader === user.id && holder.ref === ref;
    });
    if (!old && !readers.has(user.id)) continue;
    const visible = readers.has(user.id) ? projectCampaign(payload,{userId:user.id,worldTime:0}) : published;
    const envelope = readers.has(user.id) ? await encryptPersonal(user, visible, {ref,rev}) : null;
    if(!envelope && readers.has(user.id)) ui.notifications?.warn("Личные открытия для "+user.name+" доступны через PNG. После первого входа игрока в Паутину по HTTPS или localhost повторите публикацию.");
    if (!old && !envelope) continue;
    await stage(old,"Комморра • "+atlasId+" • "+user.name,user.id,ref,rev,prior?.rev,envelope);
  }
  published.campaign = {version:1,rev,ref};
  clean.dioramas.commorragh = published;
  return () => { if (archive(doc)?.current?.rev !== rev) throw conflict(); };
}
