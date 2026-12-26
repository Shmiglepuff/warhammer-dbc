export const platformSize=Object.freeze({width:32,height:12,depth:32});
// The same convex section defines the mesh rim, walking surface, picking
// and bridge abutments. Coordinates in half-widths, clockwise in X/Z.
const disk = Array.from({length:24}, (_,i) => [Math.sin(i*Math.PI/12), Math.cos(i*Math.PI/12)]);
const profiles = [
  disk,
  [[0,1],[.82,.64],[1,-.28],[.48,-1],[-.48,-1],[-1,-.28],[-.82,.64]],
  [[0,1],[.61,.64],[1,0],[.61,-.64],[0,-1],[-.61,-.64],[-1,0],[-.61,.64]],
  [[.68,1],[1,.54],[1,-.54],[.68,-1],[-.68,-1],[-1,-.54],[-1,.54],[-.68,1]]
];
export const deckProfiles = new Map(profiles.map((rim,i) => {
  const edges = rim.map(([x,z],j) => {
    const [u,v] = rim[(j+1)%rim.length];
    const a=z-v, b=u-x;
    return [a,b,a*x+b*z];
  });
  return [i ? "plaza-grav-"+(i+1) : "plaza-grav", {rim,edges}];
}));

export function insideRim(profile, x, z) {
  return profile.edges.every(([a,b,d]) => a*x+b*z <= d*1.001);
}

// Clip a local ray to the footprint. A miss through the empty corners of
// the bounding box must not select a high platform over a lower object.
export function clipRim(profile, x, z, dx, dz, near, far) {
  for (const [a,b,d] of profile.edges) {
    const rate=a*dx+b*dz, gap=d-a*x-b*z;
    if (Math.abs(rate)<1e-10) {
      if (gap<0) return null;
    } else if (rate>0) far=Math.min(far,gap/rate);
    else near=Math.max(near,gap/rate);
    if (near>far) return null;
  }
  return {near,far};
}

// A dedicated layer survives cloning, import and renaming by the GM.
export const arrivalDeck=nodes=>nodes?.find(n=>n.layerId==="sky-landing"&&deckProfiles.has(n.kitId)&&!n.inverted&&!n.tiltX&&!n.tiltZ);

export const lowerLayer="sky-lower";
export const lowerDeck=n=>n.layerId===lowerLayer&&deckProfiles.has(n.kitId)&&!n.inverted;
