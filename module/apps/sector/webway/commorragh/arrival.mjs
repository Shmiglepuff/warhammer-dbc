// Placement never removes an existing document, touches combat or switches the active scene.
export function planArrival(scene,tokens,x,y) {
  const size=scene.grid.size||100;
  const {sceneX:left=0,sceneY:top=0}=scene.dimensions||{};
  if(!x&&!y){
    x=left+Math.floor(scene.width/size/2)*size;
    y=top+Math.floor(scene.height/size/2)*size;
  }
  if(x<left||y<top||x>=left+scene.width||y>=top+scene.height) throw Error("Точка прибытия за краем сцены.");
  const rect=({x,y,width=1,height=1})=>({x,y,r:x+width*size,b:y+height*size});
  const occupied=Array.from(scene.tokens,rect), offsets=[];
  for(let dz=-6;dz<=6;dz++)for(let dx=-6;dx<=6;dx++)offsets.push([dx,dz]);
  offsets.sort(([a,b],[c,d])=>a*a+b*b-c*c-d*d);
  const walls=Array.from(scene.walls,w=>w.c);
  return tokens.map(token=>{
    const data=token.toObject();
    delete data._id;
    delete data._stats;
    delete data.combatantId;
    delete data._regions;
    delete data._movementHistory;
    if(scene.levels) {
      const first=scene.levels.get(scene.initialLevel?.id ?? scene.initialLevel) ?? scene.levels.contents[0];
      data.level=first?.id ?? null;
      data.elevation=first?.elevation?.bottom ?? 0;
    }
    for(const [dx,dy] of offsets) {
      data.x=x+dx*size; data.y=y+dy*size;
      const p=rect(data);
      if(p.x<left||p.r>left+scene.width||p.y<top||p.b>top+scene.height)continue;
      if(occupied.some(q=>q.x<p.r&&q.r>p.x&&q.b>p.y&&q.y<p.b))continue;
      if(walls.some(([x1,y1,x2,y2])=>Math.max(x1,x2)>p.x&&Math.min(x1,x2)<p.r&&Math.max(y1,y2)>p.y&&Math.min(y1,y2)<p.b))continue;
      occupied.push(p);
      return data;
    }
    throw Error("Вблизи точки прибытия недостаточно места. Выберите другую точку.");
  });
}
export async function placeParty(scene,x,y,confirm,checkTarget) {
  if(!scene?.isOwner)throw Error("Укажите доступную сцену назначения.");
  const source=canvas.scene;
  if(scene===source)throw Error("Сцена назначения уже открыта. Выберите другую сцену.");
  const tokens=canvas.tokens.controlled.map(t=>t.document);
  if(!tokens.length)throw Error("Сначала выделите токены на текущей сцене Foundry.");
  const plan=planArrival(scene,tokens,x,y);
  const name=scene.name.replaceAll("&","&amp;").replaceAll("<","&lt;");
  if(!await confirm("Разместить копии отряда?", "Сцена «"+name+"»"+(scene.active?" видна подключённым игрокам.":" не активна.")+
     " Будет создано копий · "+tokens.length+". Прибытие у ("+plan[0].x+", "+plan[0].y+"). Исходные токены и время мира сохранятся. Проверьте укрытия перед началом игры."))return;
  checkTarget();
  if(!scene.isOwner||game.scenes.get(scene.id)!==scene||source!==canvas.scene||tokens.some(t=>source.tokens.get(t.id)!==t))throw Error("Сцена изменилась. Выберите отряд повторно.");
  await scene.createEmbeddedDocuments("Token",planArrival(scene,tokens,x,y));
  ui.notifications?.info("Копии размещены. Оригиналы на месте.");
}
