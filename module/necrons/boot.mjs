// module/necrons/boot.mjs
// ════════════════════════════════════════════════════════════════════════
//  Liber Aeternum — регистрация провайдеров тестов, атак, API Кодекса,
//  обновления открытой вкладки «ГРОБНИЦА»/«НЕКРОКУЗНЯ» и авто-миграции Драйзена.
// ════════════════════════════════════════════════════════════════════════
import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { isNecrosmith, isNecronActor, getDynasty, necronTabFor } from "../constants/necrons/core.mjs";
import { necroStage, hackState, necronFlags } from "./state.mjs";
import { bindShardHooks } from "./shard.mjs";
bindShardHooks();

TEST_MOD_PROVIDERS.push((actor, { skillKey }) => {
  const out = [];
  if (!actor) return out;

  // Некрокузнец (Liber Aeternum, стр. 96–102)
  if (isNecrosmith(actor)) {
    const stg = necroStage(actor);
    const st = hackState(actor);
    const ib = Number(actor.system?.characteristics?.int?.bonus) || 0;
    if (["charm", "deceive", "commerce", "inquiry"].includes(skillKey)) {
      out.push({
        key: "ncr#core-soc", talent: "Холод Отчуждения",
        label: "Холод Отчуждения (Симбиоз с Некродермисом): социалка среди обычных людей/Астартес/Механикус",
        mod: -20, auto: false
      });
    }
    if (skillKey === "stealth" && !st.masked) {
      out.push({
        key: "ncr#res", talent: "Сломанный Резонанс",
        label: `Сломанный Резонанс: ноосферное сканирование активных гробниц (${ib * 10} м)`,
        mod: -20, auto: false
      });
    }
    if (stg === 2 && (skillKey === "techUse" || skillKey === "forbiddenLore")) {
      out.push({
        key: "ncr#s2", talent: "Идеал Энграммы (Ст. 2)",
        label: "Идеал Энграммы (Ст. 2): некронтех и Война Кодов (+1 СУ)",
        mod: 10, auto: false
      });
    }
    if (stg >= 3 && (skillKey === "trade" || skillKey === "techUse" || skillKey === "forbiddenLore")) {
      out.push({
        key: "ncr#s3", talent: `Идеал Реконструкции (Ст. ${stg})`,
        label: `Идеал Реконструкции (Ст. ${stg}): некронтех (+2 СУ, ½ времени)`,
        mod: 20, auto: false
      });
    }
    if (stg >= 4 && skillKey === "awareness") {
      out.push({
        key: "ncr#s4", talent: "Фазовое Зрение (Ст. 4)",
        label: "Фазовое Зрение (Ст. 4): следы фазирования и пространственные аномалии",
        mod: 20, auto: false
      });
    }
  }

  // Кодексы 15 Династий и Путей (Liber Aeternum, Гл. II)
  if (isNecronActor(actor)) {
    const f = necronFlags(actor);
    if (f.activeProtocol?.id === "conquering_tyrant" && f.activeProtocol.dir === "dir2" && ["command","intimidate"].includes(skillKey)) out.push({key:"ncr#tyrant",talent:"Тиран",label:"Протокол Завоевателя-Тирана",mod:15,auto:true});
    if (f.activeProtocol?.id === "undying_guardian" && skillKey==="parry") out.push({key:"ncr#guardian",talent:"Страж",label:"Протокол Несокрушимого Стража",mod:15,auto:true});
    if (f.flowingMode === "fluid") out.push({key:"ncr#fluid",talent:"Текучий сброс",label:"Выход из захвата, опутывания, мононити",mod:20,auto:false});
    const dyn = getDynasty(necronFlags(actor).dynasty);
    if (dyn?.id === "ogdobekh" && (skillKey === "techUse" || skillKey === "trade")) {
      out.push({ key: "ncr#ogdobekh", talent: "Династия Огдобих", label: "Огдобих: ремонт, крафт ЖМ и взлом (+10 Война Кодов)", mod: 15, auto: false });
    }
    if (dyn?.id === "sautekh" && (skillKey === "command" || skillKey === "logic")) {
      out.push({ key: "ncr#sautekh", talent: "Династия Саутех", label: "Саутех: Командные Протоколы и тактика", mod: 10, auto: false });
    }
  }
  return out;
});

ATTACK_CTX_PROVIDERS.push((actor, _weapon, { isMelee }, res) => {
  if (!actor || !isNecronActor(actor)) return;
  const proto = necronFlags(actor).activeProtocol;
  if (!isMelee && proto?.id === "vengeful_stars") res.hit.push({key:"ncr#stars", label:"Неотвратимая Месть • Наблюдение или до 20 м",mod:15,auto:false});
  if (isMelee && proto?.id === "hungry_void") res.hit.push({key:"ncr#void",label:"Голодная Бездна • Натиск или союзник рядом",mod:15,auto:false});
  const dyn = getDynasty(necronFlags(actor).dynasty);
  if (!dyn) return;
  if (!isMelee && dyn.id === "mephrit") {
    res.hit.push({ key: "ncr#mephrit", label: "Династия Мефрит: на ½ дальности +2 Pen (и +15% дальности)", mod: 0, auto: false });
  }
  if (isMelee && dyn.id === "novokh") {
    res.hit.push({ key: "ncr#novokh", label: "Династия Новок: раунд Натиска/входа в бой (+15 WS, +2 Pen, Proven 3)", mod: 15, auto: false });
  }
  if (isMelee && dyn.id === "maynarkh") {
    res.hit.push({ key: "ncr#maynarkh", label: "Династия Майнарх: против органики +1 СУ и переброс 1 на уроне", mod: 0, auto: false });
  }
  if (!isMelee && dyn.id === "nihilakh") {
    res.hit.push({ key: "ncr#nihilakh", label: "Династия Нигилах: удержание позиции (+10 BS и +1 AP)", mod: 10, auto: false });
  }
});

// Перерисовка открытой вкладки «ГРОБНИЦА» / «НЕКРОКУЗНЯ» при изменении актёра
Hooks.on("updateActor", (actor) => {
  const sheet = actor?.sheet;
  if (!sheet?.rendered || !necronTabFor(actor)) return;
  const el = sheet.element instanceof HTMLElement ? sheet.element : sheet.element?.[0];
  const ncrRoot = el?.querySelector?.('.tab[data-tab="necron"] > .ncr-root');
  if (ncrRoot && ncrRoot.closest(".tab")?.classList.contains("active")) {
    import("./tab.mjs").then(m => m.mountNecronTab(sheet, ncrRoot)).catch(() => {});
  }
});

async function tickAeternum(combat, end = false) {
  if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM.id !== game.user.id)) return;
  const seen = new Set();
  for (const c of combat.combatants || []) {
    const a = c.actor, f = a?.flags?.["warhammer-dbc"]?.necron;
    if (!f || seen.has(a.uuid)) continue;
    seen.add(a.uuid);
    const patch = {};
    if (end) Object.assign(patch,{ activeProtocol:null, halfTurn:"", reanimFails:0, lastReanimation:"",lastMetal:"",guardRound:"",hullShieldRound:"",haywire:0,reflexCarapace:false });
    else if (f.activeProtocol?.expires != null) {
      const left = f.activeProtocol.expires - combat.round;
      patch.activeProtocol = left <= 0 ? null : {...f.activeProtocol,roundsLeft:left};
    }
    if (Object.keys(patch).length) await a.update({"flags.warhammer-dbc.necron":patch});
  }
}
Hooks.on("updateCombat",(combat,delta,options) => { if (!options?.aeternumUndo && "round" in delta) void tickAeternum(combat); });
Hooks.on("deleteCombat",combat => { void tickAeternum(combat,true); });

Hooks.once("ready", () => {
  import("./power-engine.mjs").then(m => m.installRequests()).catch(e => console.warn("warhammer-dbc | necron power-engine:", e));
  Promise.all([import("./effects.mjs"), import("./chronicle.mjs"), import("./fields.mjs")])
    .then(([{ installEffects }, { rememberRound, forgetCombat, finishReplay }, { installFields }]) => {
      installEffects({ rememberRound, forgetCombat, finishReplay, installFields });
    })
    .catch(e => console.warn("warhammer-dbc | necron effects:", e));
  const migrateDraizen = (...args) => import("./draizen-migration.mjs").then(m => m.runDraizenWorldMigration(...args));
  game.warhammerDbc ??= {};
  game.warhammerDbc.openNecronCodex = (opts) => import("./guide.mjs").then(m => m.openNecronCodex(opts));
  game.warhammerDbc.necrons = {
    openCodex: game.warhammerDbc.openNecronCodex,
    applyHit: async (actor,dataset) => {
      if (!actor?.isOwner) return null;
      const {dmgFromDataset}=await import("../hooks/dataset.mjs");
      const {applyDamageToActor}=await import("../combat/damage.mjs");
      return applyDamageToActor(actor,dmgFromDataset(dataset));
    },
    cast: async (a,id)=>a?.isOwner && (await import("./cryptek-tab.mjs")).castCryptekPower(a,id),
    realm: async ()=>import("./realm.mjs"),
    workshop: async ()=>import("./forge.mjs"),
    effects: async ()=>import("./effects.mjs"),
    powers: async ()=>import("./power-engine.mjs"),
    migrateDraizen
  };
  // Автоматическая безопасная актуализация Драйзена (и других Некрокузнецов) под Liber Aeternum
  migrateDraizen().catch(e => console.warn("warhammer-dbc | draizen migration:", e));
});
