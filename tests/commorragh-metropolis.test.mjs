import test from "node:test";
import assert from "node:assert/strict";
import { assets, makeMap, pieceOf } from "../module/apps/sector/webway/workshop/model.mjs";
import { normalizeMap, validateMap } from "../module/apps/sector/webway/workshop/data.mjs";
import { populateDistrict } from "../module/apps/sector/webway/workshop/metropolis.mjs";
import { ground, onLand } from "../module/apps/sector/webway/workshop/terrain.mjs";

const district = (size=320, seed="Тень") => makeMap({}, "Ночь", "metropolis", size, seed);
const close = (a,b) => assert.ok(Math.abs(a-b)<.01, a+" ≠ "+b);
const pieces = map => map.nodes.map(({kitId,archetype,x,y,z,rotationY,scale}) =>
  [kitId,archetype,x,y,z,rotationY,scale]);

test("District consists of individually editable pieces on four populated layers", () => {
  const map = district();
  assert.ok(map.expansive && map.districtEntry);
  assert.equal(map.layers.length,4);
  assert.deepEqual(new Set(map.nodes.map(n=>n.layerId)),new Set(map.layers.map(l=>l.id)));
  assert.ok(map.nodes.length>400 && map.nodes.length<=480);
  assert.ok(map.nodes.every(n=>!n.locked));
  assert.equal(new Set(map.nodes.map(n=>n.id)).size,map.nodes.length);
  assert.ok(new Set(map.nodes.filter(n=>!n.kitId).map(pieceOf)).size>=14);
  assert.ok(map.terrain.paint.filter(v=>v===5).length>map.terrain.paint.length/5);
  assert.doesNotThrow(()=>validateMap(map));
  const copy = normalizeMap(map);
  assert.equal(copy.nodes.length,map.nodes.length);
  assert.deepEqual(copy.terrain.heights,map.terrain.heights);
  assert.deepEqual(copy.terrain.paint,map.terrain.paint);
});

test("Reproducible parcels and terrain with full-size architecture on large maps", () => {
  const a = district(), b = district(), c = district(500);
  assert.deepEqual(pieces(a),pieces(b));
  assert.deepEqual(a.terrain,b.terrain);
  assert.notDeepEqual(a.terrain.heights,district(320,"Сумерки").terrain.heights);
  const towers = map => map.nodes.filter(n=>!n.kitId).map(n=>n.scale);
  assert.deepEqual(towers(a),towers(c));
  const empty = normalizeMap(makeMap({},"Гавань","empty",320,"Тень"));
  assert.equal(populateDistrict(empty,"Тень"),empty);
  assert.equal(empty.nodes.length,a.nodes.length);
  assert.deepEqual(empty.nodes.map(pieceOf),a.nodes.map(pieceOf));
  assert.doesNotThrow(()=>validateMap(empty));
});

for (const size of [240,291,320,500]) {
  test("Streets connect across seven bridges and eight stairways at size "+size, () => {
    const map = district(size);
    const p = size/320;
    const steps = map.nodes.filter(n=>n.kitId==="stairs");
    const bridges = map.nodes.filter(n=>/^bridge(-|$)/.test(n.kitId));
    assert.equal(steps.length,8);
    assert.equal(bridges.length,7);
    close(ground(map,0,47*p),0);
    for(const n of steps){
      const dz = 3*n.scale*n.scaleZ;
      const north = ground(map,n.x,n.z-dz), south = ground(map,n.x,n.z+dz);
      close(north-south,Math.cos(n.rotationY)*3*n.scale*n.scaleY);
    }
    const traversable = (x,z) => onLand(map,x,z) || bridges.some(n=>{
      const dx=x-n.x, dz=z-n.z;
      const c=Math.cos(n.rotationY),s=Math.sin(n.rotationY);
      const {width,depth} = assets.get(n.kitId);
      return Math.abs(dx*c-dz*s)<=n.scale*n.scaleX*width/2 && Math.abs(dx*s+dz*c)<=n.scale*n.scaleZ*depth/2;
    });
    for (const x of [-90,0,90]) {
      for(let z=-110;z<=115;z++) assert.ok(traversable(x*p,z*p),"Gap at "+[x,z]);
    }
    for (const z of [-40,30]) {
      for(let x=-130;x<=130;x++) assert.ok(traversable(x*p,z*p),"Gap at "+[x,z]);
    }
  });
}
