// module/necrons/boot.mjs
// ════════════════════════════════════════════════════════════════════════
//  Liber Aeternum — регистрация провайдеров тестов, атак, API Кодекса,
//  обновления открытой вкладки «ГРОБНИЦА»/«НЕКРОКУЗНЯ» и авто-миграции Драйзена.
// ════════════════════════════════════════════════════════════════════════
import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { isNecrosmith, isNecronActor, getDynasty, necronTabFor } from "../constants/necrons/core.mjs";
import { necroStage, hackState } from "./console.mjs";
import { necronFlags } from "./protocols.mjs";
import { runDraizenWorldMigration } from "./draizen-migration.mjs";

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

Hooks.once("ready", () => {
  game.warhammerDbc ??= {};
  game.warhammerDbc.openNecronCodex = (opts) => import("./guide.mjs").then(m => m.openNecronCodex(opts));
  game.warhammerDbc.necrons = {
    openCodex: game.warhammerDbc.openNecronCodex,
    migrateDraizen: runDraizenWorldMigration
  };
  // Автоматическая безопасная актуализация Драйзена (и других Некрокузнецов) под Liber Aeternum
  runDraizenWorldMigration();
});
