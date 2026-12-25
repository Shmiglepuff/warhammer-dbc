// Бортовой журнал. Книга Пустоты, с. 127–143. Перевозки и боезапас
// изменяют вложенные Item, а запас в хранилищах не занимает LC.
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { signedDeg } from "../../helpers/test.mjs";
import { crewRatingSkill } from "../../constants/ship.mjs";
import { rarityDiff } from "../../constants/craft.mjs";
import { formationStats, npcOrders, massedFire } from "../../combat/void-watch.mjs";
import { transferStock, storesFor, magazineFor, applyVoyage, plasmaCost, PROVISION_QUALITY, PORTS } from "../../helpers/void-stores.mjs";
import { transit, serviceMod, yardPlan } from "../../helpers/void-voyage.mjs";

const number = (key, label, value, min = 0, max = 1000000) =>
  `<label>${label}<input type="number" step="1" min="${min}" max="${max}" data-key="${key}" value="${Number(value) || 0}"/></label>`;
const select = (key, label, options, value = "") =>
  `<label>${label}<select style="width:100%;max-width:100%" data-key="${key}">${options.map(([id,text]) =>
    `<option value="${esc(String(id))}" ${value === id ? "selected" : ""}>${esc(String(text))}</option>`).join("")}</select></label>`;
const check = (key, label, value = false) =>
  `<label><input type="checkbox" data-key="${key}" ${value ? "checked" : ""}/> ${label}</label>`;
const note = text => `<small style="grid-column:1/-1">${text}</small>`;
const options = rows => rows.map((s,i) => [i,s]);
const quality = [["poor","Poor.Q"],["common","Comm.Q"],["good","Good.Q"],["best","Best.Q"]];
const stockNames = { provisions:"Провизия", plasma:"Плазма", shells:"Базовые снаряды", mines:"Мины", craft:"Запасная эскадрилья" };
const zones = options(["Котёл","Биосфера","Ближние Внешние пределы","Дальние Внешние пределы","Точка Мандевиля"]);
const orders = { stores:"Замер запасов", power:"Распределение энергии", transfer:"Перенос припасов", journey:"Переход и пайки", transit:"Перелёт внутри системы",
  scan:"Обследование системы", port:"Закупка в порту", service:"Обслуживание", repair:"Ремонт", yard:"Постройка на верфи", squad:"Эскадра и приказы НИП" };
const damaged = i => i.type === "component" && !i.system.voidPowerLost && i.system.status !== "destroyed"
  && (i.system.damaged || ["damaged","unpowered","depressurized"].includes(i.system.status) || i.flags?.["warhammer-dbc"]?.beforeRugged);
const skill = actor => Number(actor.system.derived?.crewRatingOverride || crewRatingSkill(actor.system.crew?.rating))
  + (Number(actor.system.derived?.combat?.crBonus) || 0);
const gunsOf = actor => actor.items.filter(i => i.type === "component" && i.system.kind === "weapon")
  .map(i => [i, magazineFor(i, actor)]).filter(([,m]) => m);

export function consoleForms(actor) {
  const s = actor.system, d = s.derived || {}, st = storesFor(actor), guns = gunsOf(actor);
  const stores = [["plasma",`Бак · ${st.fuel}/${st.fuelMax} тун.`],["provisions",`Склад · ${st.food}/${st.foodMax} гр.`]];
  const magazines = guns.map(([i,m]) => [i.id,`${i.name} · ${m.value}/${m.max} ${m.unit}`]);
  const cargo = actor.items.filter(i => i.type === "cargo" && !i.system.shipSupply && i.system.quantity > 0)
    .map(i => [i.id,`Трюм · ${i.name} ×${i.system.quantity}`]);
  const inf = number("inf","Влияние (Inf)",s.influence || 30), mod = number("mod","Прочие модификаторы",0,-200,200);
  const q = select("quality","Качество",quality,"common");
  const current = s.voidStores || {};
  const time = number("timeRatio","Дней в мире за день в варпе",current.timeRatio ?? 12,1,1000);
  return {
    stores: number("plasma","Бак, туны",st.fuel,0,st.fuelMax) + number("food","Склад, грузы",st.food,0,st.foodMax)
      + select("quality","Текущий паёк",quality,current.foodQuality || "common") + time
      + (!st.people || current.people ? number("people","Экипаж при 100 CP",current.people || 0,0,100000000) : "")
      + guns.map(([i,m]) => number("mag-"+i.id,`${esc(i.name)} · до ${m.max} ${m.unit}`,m.value,0,m.max)).join("")
      + note("Ручная корректировка. При стрельбе заряды вычитаются автоматически. Для запуска торпеды также нужен предмет с боеголовкой."),
    power: select("mode","Приоритет на этот СХ",[["balanced","Равномерно"],["engines","Двигатели · +1 SPD"],["shields","Щиты · +1 VS, −1 SPD"],["weapon","Орудие · +5 BS, −1 SPD"]],current.power)
      + select("gun","Орудийный узел",actor.items.filter(i=>i.type==="component" && i.system.kind==="weapon").map(i=>[i.id,i.name]),current.powerGun)
      + check("reserve","Направить резерв в скорость",current.reserveSpeed)
      + check("stop","Снять перегрузку двигателей")
      + note("Двигатели забирают 1 VS, без щитов −5 MN. При резерве от 10% или 20% прибавляется 1 или 2 SPD."),
    transfer: select("source","Откуда",[...cargo,stores[0],...magazines]) + select("target","Куда",[...stores,...magazines])
      + number("qty","Туны, грузы провизии или заряды",50,1)
      + note("1 груз в час, в бою — за успех переоснащения. Между орудиями сверяйте совместимость калибров. 1 плазменный заряд = 2 туна."),
    journey: select("mode","Режим хода",[["orbit","Орбита / тихий ход, дни"],["warp","Варп, дни"],["cruise","Перелёт, VL"],["hard","Перегон, VL"]])
      + number("units","Дней или VL",0) + number("months","Полных месяцев на борту",1,0,120)
      + check("ration","Урезать пайки (−2 CM/мес.)") + number("hungerDays","Дней без еды сверх полных месяцев",0,0,29)
      + note("Для ручного учёта. Переход по карте сектора сам вычитает топливо и провиант. Запасы в трюме используются после встроенных."),
    transit: select("from","Откуда",zones) + select("to","Куда",zones,1)
      + number("start","Декан отправления",1,1,10) + number("end","Декан прибытия",2,1,10)
      + number("hdw","Ход HDW",d.headwayLoaded || d.headway || 1,1) + select("star","Звёзды",options(["Слабые","Обычные","Сильные"]),1)
      + number("course","Курс, СУ (+) или СП (−)",0,-50,50) + number("hard","Перегон, СУ (+) или СП (−)",0,-50,50)
      + number("detour","Обход, дней",0,0,7) + check("moon","К спутнику") + check("station","У станции")
      + select("body","Гравитационный манёвр",[["","Нет"],["gas","Газовый гигант (−10)"],["planet","Планета (−20)"],["star","Звезда (−20)"]])
      + number("gravity","Манёвр, СУ (+) или СП (−)",0,-50,50) + check("spend","Списать плазму"),
    scan: select("mode","Задание",[["system","Первичный обзор"],["body","Разведка недр"],["anomaly","Исследование аномалии"]])
      + number("skill","Scrutiny (P)",skill(actor)) + number("dt","DT",d.chars?.detection,-100,200) + mod,
    port: select("port","Место",options(PORTS.map(p=>p[0]))) + select("stock","Припас",Object.entries(stockNames))
      + q + select("gun","Орудие для снарядов",guns.filter(([,m])=>m.cargo==="shells").map(([i])=>[i.id,i.name]))
      + inf + mod + note("Один тест на вид припаса в порту за неделю. Учитывайте модификаторы реквизиции места без штрафа за количество. Эскадрильи назначает МИ."),
    service: inf + select("yard","Место обслуживания",[[-10,"Захолустье / дикий"],[0,"Колония / фронтир / агро"],[10,"Цивилизованный / добывающий / пираты"],[20,"Улей / крепость / храм"],[30,"Кузня / Флот / судоверфь"]],10)
      + mod + note("Успех заполнит бак, склад провизии и крюйт-камеры. Особые боеголовки учитываются отдельно."),
    repair: select("mode","Ремонт",[["crew","Силами команды"],["rough","Грубый ремонт"],["dock","В доках"],["mine","Добывающий мир"]])
      + number("skill","Tech-Use (I)",skill(actor)) + number("weeks","Недель работы команды",1,1,52)
      + select("node","Узел для грубого ремонта",actor.items.filter(damaged).map(i=>[i.id,i.name])) + inf + mod,
    yard: check("component","Изготовление узла") + check("rush","Спешная постройка")
      + number("spc","SPC",d.space?.max) + number("sp","SP с качеством",d.sp?.used || 0)
      + number("rarity","Редкость",0,-5,5) + q + number("easy","Easy Construction (X)",0,0,5) + number("failed","Провалы реквизиции узла",0)
      + select("yard","Верфь",[[5,"Малая · до фрегата, R 1"],[10,"Средняя · до крейсера, R 3"],[15,"Крупная · любая"]],10)
      + select("workers","Бригады",[[-5,"Половина"],[0,"Одна"],[10,"Две"],[20,"Четыре"]],0)
      + number("skill","Средний предел рабочих",35,1),
    squad: number("cr","CR для приказов",skill(actor),20,60)
      + note("Выделите токены кораблей эскадры для проверки непрерывного строя в ПЕ. Данные массированного огня — расчёт, каждый участник тратит свою S.")
      + number("strength","Основное орудие, S",1,1) + number("count","Однотипных орудий в дальности",1,1,100)
  };
}

const nodeUpdate = i => ({ _id: i.id, "system.status": "intact", "system.damaged": false,
  ...(i.flags?.["warhammer-dbc"]?.beforeRugged ? {
    "system.quality": i.flags["warhammer-dbc"].beforeRugged, "flags.warhammer-dbc.-=beforeRugged": null
  } : {}) });

export async function executeLog(sheet, action, v) {
  const a = sheet.actor, s = a.system, d = s.derived || {}, st = storesFor(a), rolls = [], lines = [];
  if (!a.isOwner) throw new Error("Нужны права владельца корабля.");
  const roll = async formula => {
    const r = await new Roll(formula).evaluate();
    rolls.push(r);
    return r.total;
  };
  const test = async threshold => {
    const val = await roll("1d100"), deg = signedDeg(val, threshold);
    lines.push(`Бросок ${val} против ${threshold}: ${Math.abs(deg)} ${deg > 0 ? "СУ":"СП"}.`);
    return deg;
  };
  if (action === "stores" || action === "service") {
    let fill = action === "stores";
    if (!fill) {
      const result = await test(v.inf + serviceMod(a,v.yard) + v.mod);
      lines.push(`Обслуживание: ${await roll("1d10")} дн.`);
      fill = result > 0;
      if (!fill) lines.push(`МИ выбирает последствие за каждый провал (с. 139).`);
    }
    if (fill) {
      const guns = gunsOf(a).map(([i,m]) => {
        const value = v["mag-"+i.id] ?? m.max;
        return { _id:i.id, "flags.warhammer-dbc.magazine": Math.max(0, Math.min(m.max,value)) };
      });
      if (guns.length) await a.updateEmbeddedDocuments("Item", guns);
      await a.update({ "system.voidStores.plasma": v.plasma ?? st.fuelMax,
        ...(v.people != null ? { "system.voidStores.people": v.people } : {}),
        "system.voidStores.foodQuality": v.quality ?? "common",
        "system.voidStores.timeRatio": v.timeRatio ?? s.voidStores?.timeRatio ?? 12,
        "system.supplies.value": (v.food ?? st.foodMax) / st.unit });
      lines.push(`Плазма: ${v.plasma ?? st.fuelMax} тун. Провизия: ${v.food ?? st.foodMax} гр. Крюйт-камер: ${guns.length}.`);
    }
  } else if (action === "power") {
    if (v.mode==="weapon" && !v.gun) throw new Error("Выберите оружие.");
    await a.update({"system.voidStores.power":v.mode,"system.voidStores.powerGun":v.mode==="weapon"?v.gun:"",
      "system.voidStores.reserveSpeed":v.reserve,...(v.stop ? {"system.voidStores.overdrive":0} : {})});
    const c=a.system.derived?.chars || {};
    lines.push(`SPD ${c.speed||0}, VS ${c.voidShields||0}, MN ${c.manoeuvrability||0}.`);
  } else if (action === "transfer") {
    const tr = await transferStock(a,v.source,v.target,v.qty);
    lines.push(`Перенесено: ${tr.qty}. ${tr.hours} ч. вне боя или столько же СУ переоснащения для крюйт-камеры.`);
  } else if (action === "journey" || action === "transit") {
    let fuel;
    if (action === "transit") {
      const tFlags = d.crewTalents?.flags || {};
      const t = transit({
        ...v,
        orbitalReckoner: Boolean(v.orbitalReckoner || tFlags.orbitalReckoner),
        slingshotMaster: Boolean(v.slingshotMaster || tFlags.slingshotMaster)
      });
      fuel = plasmaCost(st,v.hard ? "hard" : "cruise",Math.ceil(t.distance));
      lines.push(`${t.distance} VL при HDW ${t.speed}. Срок: ${v.moon ? (24*t.days).toFixed(1)+" ч." : t.days+" сут."}. Плазма: ${fuel} тун.`);
      if (t.failure) lines.push("Срыв перегона. Критический эффект «Отказ двигателей» посреди пути.");
      if (t.encounters) {
        const checks = await Promise.all(Array.from({length:t.encounters},()=>roll("1d10")));
        lines.push(`Случайные встречи (${t.threshold}+): ${checks.join(", ")}. Событий: ${checks.filter(r=>r>=t.threshold).length}.`);
      }
    } else fuel = plasmaCost(st,v.mode,v.units);
    if (v.spend || action === "journey") {
      const used = await applyVoyage(a,{fuel, months:v.months, ration:v.ration, hungerDays:v.hungerDays});
      lines.push(`Расход ${fuel-used.missing} тун. Остаток ${used.fuel} тун. и ${used.food} гр.${used.missing ? " Не хватило "+used.missing+" тун." : ""}`);
      if (used.hungry) lines.push(`Голод: ${used.hungry} сут. Потери CP и CM учтены.`);
      if (used.waste) lines.push(`Излишек урожая к продаже: ${used.waste} гр.`);
    }
  } else if (action === "scan") {
    if (v.mode === "system") lines.push(`${await roll("1d5")} ч. Обнаружены звезда, границы зон, активность вокса и крупные тела.`);
    const deg = await test(v.skill + v.dt + v.mod - (v.mode === "anomaly" ? 10 : 0));
    if (deg > 0) lines.push(v.mode === "anomaly" ? `МИ раскрывает категорию и уточняет слухи (${deg-1}).`
      : v.mode === "body" ? `Ресурсы или ступени изобилия: ${deg}. Склады и руины — неопознанные структуры.`
        : `Дополнительных сведений о жизни, воксе и других объектах: ${deg}.`);
  } else if (action === "port") {
    const gun = a.items.get(v.gun), key = v.stock;
    if (key === "shells" && !gun) throw new Error("Нет орудия для снарядов.");
    const rarity = {provisions:PROVISION_QUALITY[v.quality].rarity, plasma:0, mines:0, craft:2, shells:(Number(gun?.system.rarity)||0)-2}[key];
    const bonus = PORTS[v.port][{shells:1,mines:1,plasma:2,provisions:3,craft:4}[key]];
    if (bonus == null) throw new Error("В этом порту припас недоступен.");
    const deg = await test(v.inf + rarityDiff(rarity) + bonus + v.mod);
    const name = stockNames[key]+(key==="shells" ? " · "+gun.name : "");
    lines.push(`${esc(name)} (R ${rarity}): ${Math.max(0,deg)}. Повторный тест в этом порту — через неделю.`);
    if (deg > 0 && key !== "craft") {
      await a.createEmbeddedDocuments("Item", [{ name, type:"cargo", system:{cargoType:key, lc:1, quantity:deg,
        quality:key==="provisions"?v.quality:"common", rarity, baseRarity:String(rarity), rarityManual:true, shipSupply:false},
        flags:{"warhammer-dbc":{gunModel:key==="shells"?gun.name:""}} }]);
      lines.push("Груз размещён в трюме. Для загрузки в хранилища выберите «Перенос припасов».");
    }
  } else if (action === "repair") {
    if (v.mode === "rough") {
      const item = a.items.get(v.node);
      if (!item || !damaged(item)) throw new Error("Нет подходящего повреждённого узла.");
      if (await test(v.skill+v.mod)>0) {
        await item.update({"system.status":"intact","system.damaged":false,"system.quality":"poor",
          "flags.warhammer-dbc.beforeRugged":item.system.quality || "common"});
        lines.push(`${esc(item.name)} возвращён в строй с Poor.Q до полного ремонта.`);
      }
      lines.push("Срок — неделя.");
    } else {
      const now = Number(s.hullIntegrity?.value)||0, lack = Math.max(0,(d.hullIntegrityMax||0) - now);
      let restored = 0, success = false;
      if (v.mode === "crew") {
        let sum = 0, wins = 0;
        for (let k=0;k<v.weeks;k++) {
          const deg = await test(v.skill + v.mod);
          sum += deg;
          if (deg>0) wins++;
        }
        success = sum >= 0;
        if (success && wins) restored = Math.min(lack, await roll(`${wins}d5`));
        lines.push(`Срок: ${v.weeks} нед. Итог СУ − СП: ${sum}.`);
      } else {
        if (!lack) throw new Error("Корпус не требует восстановления.");
        success = await test(v.inf - 10 + v.mod) > 0;
        if (success) restored = Math.min(lack, v.mode === "mine" ? 10 : 5);
        lines.push(success ? `Срок: ${restored} дн.` : `До повторного запроса ${await roll("1d5")} нед.`);
      }
      if (success) {
        const items = a.items.filter(damaged).map(nodeUpdate);
        if (items.length) await a.updateEmbeddedDocuments("Item",items);
        if (restored) await a.update({"system.hullIntegrity.value":now+restored});
        lines.push(`Восстановлено ${restored} HI, узлов: ${items.length}.`);
      }
    }
  } else if (action === "yard") {
    if (v.component && v.rarity > [0,1,3,5][v.yard/5]) throw new Error("На этой верфи узел такой редкости не изготавливают.");
    const plan = yardPlan({...v,rarityMod:rarityDiff(v.rarity)});
    lines.push(`Банк ${plan.required} СУ. Верфь добавляет ${plan.monthly} СУ/мес. Срок ${plan.months} мес. без простоев. Обстоятельства: ${plan.event}.`);
  } else if (action === "squad") {
    const o = npcOrders(v.cr), f = massedFire(Array(v.count).fill({ wType:"macrobattery",strength:v.strength,range:1,distance:0 }));
    lines.push(`CR ${v.cr}: вылетов ${o.sorties}, восстановление ${o.repairs} узлов или пожаров за ${o.turns} СХ, наведение +${o.accuracy} BS / +${o.detection} DT, полный ход +${o.ahead} SPD, манёвр +${o.maneuver} MN.`,
      `Массированный огонь ${v.count} однотипных узлов: +${f.bonus} BS, S ${f.strength}. Не более одного крита.`);
    const profiles = (globalThis.canvas?.tokens?.controlled || []).filter(t=>t.actor?.type==="ship").map(t=>{
      const c = t.actor.system.derived?.chars || {};
      return { p:t.center,cr:skill(t.actor),mn:c.manoeuvrability||0,dt:c.detection||0 };
    });
    if (profiles.length > 1) {
      const form = formationStats(profiles,(x,y)=>canvas.grid.measurePath([x.p,y.p]).distance);
      lines.push(form.connected ? `Строй: CR ${form.cr}, MN ${form.mn}, инициатива 1d10 + ${form.initiative}.` : "Строй разорван: интервал более 3 ПЕ.");
    }
  }
  await sheet._chat(`<div class="roll-header">${esc(orders[action])} · ${esc(a.name)}</div>${lines.map(l=>`<div class="roll-threshold">${l}</div>`).join("")}`,rolls);
}

export function openVoidConsole(sheet) {
  const actor = sheet.actor, st = storesFor(actor);
  const forms = consoleForms(actor);
  new WhDialog({
    title: "Бортовой журнал",
    content: `<div style="display:grid;gap:8px;min-height:0">
      <b>${esc(actor.name)} · ${st.fuel}/${st.fuelMax} тун. · ${st.food}/${st.foodMax} гр.</b>
      <small>${st.people ? `Экипаж при 100 CP — ${st.people.toLocaleString("ru-RU")}. Расход за месяц — ${st.monthlyUse} гр.` : "Численность экипажа неизвестна. До ввода численности запасы показаны в месяцах."} Урожай — ${st.harvest}.</small>
      ${select("order","Действие",Object.entries(orders))}
      <div data-fields style="display:grid;align-content:start;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;overflow:auto;max-height:min(350px,42vh);padding:4px 8px 8px 0">${Object.entries(forms).map(([id,body])=>`<div data-form="${id}" style="display:${id==="stores"?"contents":"none"}">${body}</div>`).join("")}</div>
    </div>`,
    render: html => {
      const el = html[0] ?? html;
      el.querySelector("[data-key=order]").addEventListener("change",e=>{
        for (const section of el.querySelectorAll("[data-form]")) {
          section.style.display = section.dataset.form === e.target.value ? "contents" : "none";
        }
      });
    },
    buttons: {
      run:{label:"Выполнить",callback:async html=>{
        try {
          const root = html[0] ?? html;
          const order = root.querySelector("[data-key=order]").value;
          const fields = root.querySelector(`[data-form="${order}"]`).querySelectorAll("[data-key]"), v = { order };
          for (const x of fields) {
            if (x.type === "number" && (!x.value || !x.checkValidity())) throw new Error("Проверьте диапазон чисел.");
            v[x.dataset.key] = x.type === "checkbox" ? x.checked : x.type === "number" || ["port","yard","workers","from","to","star"].includes(x.dataset.key) ? Number(x.value) : x.value;
          }
          await executeLog(sheet,v.order,v);
        } catch (e) {
          ui.notifications.warn(e.message);
          return false;
        }
      }},
      cancel:{label:"Закрыть"}
    }, default:"cancel"
  },{ width:600, resizable:true, classes:["warhammer-dbc","wh-void-console"] }).render(true);
}
