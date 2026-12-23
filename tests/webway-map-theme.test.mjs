import test from "node:test";
import assert from "node:assert/strict";
import { cityTop, cityState, cityRail } from "../module/apps/sector/webway/commorragh/panel.mjs";
import { renderWebwayTopbar } from "../module/apps/sector/webway/webway-inspector.mjs";
import { mapTheme, defaultMapTheme } from "../module/apps/sector/webway/overlay/map-theme.mjs";
import { COMMORRAGH_DATA, COMMORRAGH_STRATA } from "../module/apps/sector/webway/webway-diorama-data.mjs";

const model = () => ({
  city:cityState(), dioramaData:COMMORRAGH_DATA, inspCollapsed:true,
  dioramaStrata:new Set(COMMORRAGH_STRATA.map(s=>s.id)), undo:[], redo:[]
});

test("Обзор, маршруты и инструменты ведущей используют общую панель Картографа", () => {
  const st = model();
  for (const gm of [true,false]) {
    const web = renderWebwayTopbar({W:{},view:{nodes:[],edges:[]},uiState:st,isGM:gm});
    const city = cityTop(st,gm);
    for (const html of [web,city]) {
      assert.match(html,/ww-mapbar/);
      assert.match(html,/ww-mode-tabs/);
      assert.equal(html.includes("Редактор"),gm);
      assert.equal(html.includes("toggle-as-player"),gm);
      assert.equal(html.match(/aria-pressed="true"/g)?.length,1);
    }
    assert.match(city,/data-wwact="cc-open" data-id="routes"/);
    assert.match(city,/data-wwact="exit-diorama"/);
  }
  st.inspCollapsed=false;
  st.city.tab="routes";
  assert.match(cityTop(st,true),/aria-pressed="true"[^>]+data-id="routes"/);
  st.asPlayer=true;
  assert.doesNotMatch(cityTop(st,true),/Редактор|cc-builder|data-wwact="undo"/);
  assert.match(cityTop(st,true),/К ведущей/);
  const levels=cityRail(st);
  assert.equal(levels.match(/data-wwact="cc-level"/g).length,COMMORRAGH_STRATA.length+1);
  assert.equal(levels.match(/aria-pressed="true"/g).length,1);
});

test("Подписи карты следуют теме и размеру текста без чтения CSS на каждом кадре", () => {
  const root={className:"wh-theme-imperium"};
  const style={"--sx-acc":" #55aa99 ","--f-label":"MapUI, sans-serif"};
  let reads=0;
  const host={ownerDocument:{documentElement:root,defaultView:{getComputedStyle(){
    reads++;
    return {getPropertyValue:name=>style[name] || ""};
  }}}};
  const first=mapTheme(host);
  assert.equal(first.accent,"#55aa99");
  assert.match(first.font,/13px MapUI/);
  assert.equal(mapTheme(host),first);
  assert.equal(reads,1);
  root.className="wh-theme-night wh-fz-2";
  style["--wfz"]="2.5px";
  style["--sx-acc"]="#7ec2ff";
  const next=mapTheme(host);
  assert.equal(next.accent,"#7ec2ff");
  assert.equal(next.size,3);
  assert.notEqual(next.font,first.font);
  assert.equal(reads,2);
  assert.equal(mapTheme({}),defaultMapTheme);
});
