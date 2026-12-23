// All stair variants use the same local datum and negative-Z ascent. A
// different run of treads therefore preserves the continuous walking grade.
export const approach={
  kabal: {stair:"stairs",width:10,fire:"brazier"},
  palace:{stair:"stairs-6",width:11.5,fire:"brazier-2",crown:"lamp-6"},
  coven: {stair:"stairs-2",width:7.6,fire:"brazier-4",crown:"lamp-7"},
  arena: {stair:"stairs-6",width:11.8,fire:"brazier"},
  docks: {stair:"stairs-4",width:10.8,fire:"lamp-4",crown:"mast-2"},
  market:{stair:"stairs-3",width:7.2,fire:"lamp-3"},
  fringe:{stair:"stairs-5",width:6.4,fire:"brazier-5",open:true},
  shadow:{stair:"stairs-4",width:6.8,fire:"brazier-4",open:true},
  temple:{stair:"stairs-3",width:8.6,fire:"brazier-3"},
  scar:  {stair:"stairs-5",width:8.3,fire:"brazier-5",open:true}
};

// Keep the view from the street distinct in each borough. Coordinates are
// metres on the default 320 m plan. Freestanding objects use the baked floor;
// consoles, layered seating and moored craft use explicit elevations.
export function furnish(style,{high,spanAt,lintel,groundY,flat}){
  const place=(id,x,z,yaw=0,size=1,y=groundY(x,z),layer=2)=>{
    const n=high(id,x,z,y,yaw,layer);
    n.scale=Math.round(n.scale*size*1000)/1000;
    return n;
  };
  const sides=[-1,1];
  if(style==="arena"){
    // Radial stone seats, supported canopies and a box above the signal arch.
    place("tribune-2",0,-29,0,1.34,lintel,1);
    for(const s of sides){
      const yaw=-s*32,x=s*9.85;
      const stand=place("tribune-5",x,20,yaw,1.21,undefined,1);
      stand.scaleX=.96;
      const wall=place("wall-5",s*10.25,14.55,yaw,1.18,undefined,1);
      wall.scaleZ=2.8;
      place("tribune-4",s*10.25,14.55,yaw,1.14,groundY(s*10.25,14.55)+3.46,1);
      place("banner-6",s*6,23.9,-s*19,1.42,undefined,3);
      place("brazier",s*5.22,17.4,0,.92,undefined,3);
      place("pit-4",s*10.4,24.45,yaw,.69).scaleY=.54;
    }
    return;
  }
  if(style==="docks"){
    // A broadside sail on the high berth and a second craft approaching
    // under the port crane. The service gantry clears the loaded ramp.
    place("skiff-3",0,-29,76,3.52,lintel+.26);
    place("skiff-4",-14,8,56,1.59,10.6).tiltZ=-9;
    const height=flat?3.7:10.9;
    spanAt("pipe-2",0,1.5,height,13.8,1.38).scaleY=.74;
    for(const s of sides){
      place("mast-3",s*6.02,17.6,-s*32,1.13,undefined,3);
      place("crate-4",s*8.46,23.55,-s*9,1.24);
      place("crate-2",s*7.42,24.54,s*14,.92);
      place("barrel-4",s*9.9,24.8,0,1.1);
      place("lamp-4",s*5.62,24.2,0,1.31,undefined,3);
      spanAt("pipe-3",s*5.05,19.5,0,8.9,.76,true).scaleY=.7;
    }
    return;
  }
  if(style==="coven"){
    // Outgrowths climb the steps; translucent vats feed the collector.
    place("portal-4",0,-6,0,1.49,flat?0:8,1);
    for(const s of sides){
      place(s<0?"growth-3":"growth-4",s*5.34,14,0,1.08).scaleY=1.57;
      place(s<0?"growth-2":"growth-7",s*5.18,7.8,-s*15,.88);
      place("tank-3",s*7.94,23.9,-s*20,1.12);
      place("lamp-7",s*5.18,23.2,0,1.26,undefined,3);
      place("pump",s*10.69,23.6,-s*23,.72);
      spanAt("canal-2",s*4.73,19.5,-.08,8.8,.85,true);
    }
    return;
  }
  if(style==="market"){
    // A winch between the twin auction towers, with asymmetric suspended
    // stock. The different ropes never obstruct the central procession.
    spanAt("pipe-2",0,20,9.3,17.45,.78).scaleY=.63;
    for(const s of sides){
      const height=s<0?1.26:.96;
      place(s<0?"cage-5":"cage-3",s*5,20,8*s,height,9.36-3*height);
      place(s<0?"stall-6":"stall-3",s*7.31,24.22,-s*27,1.32);
      place(s<0?"stall-2":"stall-4",s*11.4,24.68,-s*19,1.07);
      place("lamp-3",s*4.83,24.96,0,1.18,undefined,3);
      place("crate",s*8.66,26.06,-s*13,.72);
      place("stock-2",s*5.37,16.9,-s*31,.88);
    }
    return;
  }
  if(style==="fringe"){
    // Lean-tos and a settlement pressed up against a broken retaining wall.
    place("shack-4",-7.68,24.51,27,1.03);
    place("stall-5",6.86,23.9,-25,1.21);
    place("shack-2",12,22.96,-32,1.17);
    place("barricade-2",-4.82,17.8,71,.76);
    place("wall-7",5.5,11,-93,1.09,undefined,1);
    place("lamp-3",-5.31,23,0,1.26,undefined,3);
    place("brazier-5",4.55,24,0,.91,undefined,3);
    for(let i=0;i<6;i++)place(i%2?"barrel-2":"rubble-5",(i%2?-1:1)*(6+i*.92),26+i*.23,i*44,.53);
    return;
  }
  if(style==="shadow"){
    // A hollow central view into the rift, pierced by a descending spire.
    const spire=place("glb-inverted_spire",0,-25,180,1.43,flat?34:42,1);
    spire.inverted=true;
    place("portal-3",0,15.2,0,1.68,.04,1);
    for(const s of sides){
      place("brazier-4",s*4.72,22.21,0,1.32,undefined,3);
      place("obelisk-5",s*6.5,24.95,s*38,1.09).scaleY=1.76;
      place("lamp-7",s*5.5,17.73,0,.89,undefined,3);
      for(let i=0;i<3;i++){
        const fin=place("obelisk-3",s*(7+i*2.7),-22-2*i,s*33,.61+i*.12,(flat?20:28)+i*2.4,1);
        fin.inverted=true;
        fin.tiltZ=-s*(6+i*4);
      }
    }
    return;
  }
  if(style==="scar"){
    // The broken viaduct leaves the portal exposed to a swirl of debris.
    for(const s of sides){
      place("wall-7",s*6.52,23.2,-s*58,.67);
      place("brazier-5",s*4.5,17.12,0,.91,undefined,3);
      place("rubble-4",s*5.7,24.87,s*47,.86);
      for(let i=0;i<4;i++){
        const z=4+i*2.37;
        const shard=place(i===1?"obelisk-4":"rubble",s*(6.33-i*.66),z,i*42,.94-i*.09,14.3-i*2.47);
        shard.inverted=i%2===1;
        shard.tiltZ=s*(18+i*19);
        shard.tiltX=i*23;
      }
    }
    return;
  }
  const palace=style==="palace";
  place(palace?"pavilion-5":"shrine-3",0,-29,0,1.12,lintel,1);
  for(const s of sides){
    if(palace){
      place("fountain-5",s*8.22,24.18,-s*15,.9);
      place("lamp-6",s*5.41,23.9,0,1.43,undefined,3);
      place("banner",s*5.5,17.46,-s*29,1.19,undefined,3);
      place("pavilion-3",s*13.4,6,-s*44,1.08,undefined,1);
    }else{
      place("altar-2",s*8.56,23.33,-s*13,1.16);
      place("brazier-3",s*5.3,24.57,0,1.23,undefined,3);
      for(let i=0;i<3;i++){
        place("obelisk",s*5.62,12-i*4,0,.84).scaleY=1.2+i*.34;
      }
      place("banner-4",s*5.6,17.82,-s*32,1.2,undefined,3);
    }
  }
}
