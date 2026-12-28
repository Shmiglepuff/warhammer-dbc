// Prepared data only. Timed entries never modify a character's purchased advances.
export const NS = "warhammer-dbc";
export function effectsOf(a) {
  const rows=a?.flags?.[NS]?.aeternumEffects;
  return Array.isArray(rows) ? rows : [];
}
export function defectCount(a,id) {
  const count=i=>i?.flags?.[NS]?.defects?.filter?.(d=>d===id)?.length||0;
  let n=count(a);
  for(const item of a?.items||[])if(item.system?.equipped||item.system?.installed)n+=count(item);
  return n;
}
export function modifier(a,k) {
  let total=0,penalty=0,passive=0,sources=0,positive=0;
  for (const e of effectsOf(a)) {
    const n=Number(e.mods?.[k])||0;
    if(k==="pr" && n<0 && e.passive) {passive=Math.min(passive,n);sources++;}
    else if(k==="pr" && n<0)penalty=Math.min(penalty,n);
    else if(["shield","superAP","hover","flyer","living"].includes(k))positive=Math.max(positive,n);
    else total+=n;
  }
  if(k==="skill.stealth")total-=10*defectCount(a,1);
  if(k==="pr")return total+Math.max(-6,penalty+Math.max(-3,passive-Math.max(0,sources-1)));
  return total+positive;
}
export function statusOverlay(actor,system) {
  for (const e of effectsOf(actor)) {
    if (system.conditions) for (const key of e.status||[]) {
      if (Object.hasOwn(system.conditions,key)) system.conditions[key]=true;
    }
  }
}
export function timing(rounds, combat=globalThis.game?.combat, now=globalThis.game?.time?.worldTime||0) {
  const d=Math.max(0,Number(rounds)||0);
  return combat?.started ? {combat:combat.id,round:combat.round,turn:combat.turn??0,until:d?combat.round+d:null}
    : {seconds:d?Number(now)+d*5:null};
}
export function isDue(row,c,ending=false,now=0) {
  if (row.permanent) return false;
  if (row.seconds && now>=row.seconds)return true;
  if (ending&&row.keepClock || !row.combat) return false;
  if (row.combat!==c?.id) return false;
  return ending || (row.until!=null && (c.round>row.until ||
    (c.round===row.until && (c.turn??0)>=(row.turn??0))));
}
export function mergeRows(rows,entry) {
  // A second application of the same family refreshes it, it never adds another bonus.
  return rows.filter(x=>x.key!==entry.key).concat(entry);
}
export function physicalHit(d){
  if(d.fromPsy||d.psyPower||d.warpWeapon||d.force||d.daemonic||d.transdimensional||d.hasDistortion||d.unsoakable||d.titanic||d.beam||d.flame||d.spray)return false;
  return !!(d.bolt||d.missile||d.projectile||["impact","rending","explosive"].includes(d.damageType)&&(d.attackerUuid||d.attackerTokenUuid||d.weaponId||d.isMelee));
}
export function applyIncoming(actor,d) {
  if (!effectsOf(actor).length) return d;
  const v=k=>modifier(actor,k);
  const warp=d.fromPsy || d.warpWeapon || d.hasDistortion || d.distortion || d.transdimensional || d.titanic;
  const reduce=warp?0:v("damp");
  const shield=warp?0:v("deflect");
  const patch={...d};
  if (reduce && !d.unsoakable) patch.rawDamage=Math.max(0, Number(d.rawDamage||0)-reduce);
  if (shield) {
    patch.penetration=Math.max(0,Number(d.penetration||0)-shield);
    if (d.basePenetration!=null) patch.basePenetration=Math.max(0,d.basePenetration-shield);
    patch.felling=Math.max(0,Number(d.felling||0)-shield);
  }
  if (v("corrosionProof")) Object.assign(patch,{corrosive:false,corrosiveRating:0,corrosiveFormula:""});
  if (v("ward")) patch.shieldRatingPenalty=(Number(d.shieldRatingPenalty)||0)+v("ward");
  if (v("fieldOff")) patch.ignoreShield=true;
  if (reduce || v("flameProof")) Object.assign(patch,{flame:false,flameRating:0});
  if (reduce) Object.assign(patch,{shocking:false,concussiveRating:0});
  return patch;
}
