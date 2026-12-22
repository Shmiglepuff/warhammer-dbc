// Собственная дальняя панорама. Пять планов в одной цилиндрической текстуре,
// рассчитанной один раз на контекст. Никаких зданий из закрытых данных кампании.
function drawSkyline(ctx, width, height) {
  let seed = 449319;
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
  const line = (x1,y1,x2,y2,w,color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
  };
  const arc = (x,y,w,h,top,weight,color) => {
    ctx.beginPath(); ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x + w * .5, top, x+w, y+h);
    ctx.lineWidth = weight; ctx.strokeStyle = color; ctx.stroke();
  };

  function needle(x,y,h,r,ink,lean) {
    ctx.fillStyle = ink;
    ctx.beginPath(); ctx.moveTo(x-r,y+2);
    ctx.lineTo(x-r*.83,y-h*.33);
    ctx.lineTo(x-r*1.24,y-h*.43);
    ctx.lineTo(x-r*.62,y-h*.39);
    ctx.quadraticCurveTo(x-r*.12,y-h*.44,x+lean,y-h);
    ctx.quadraticCurveTo(x+r*.16,y-h*.46,x+r*.6,y-h*.39);
    ctx.lineTo(x+r*1.22,y-h*.43);
    ctx.lineTo(x+r*.7,y-h*.33);
    ctx.lineTo(x+r,y+2);
    ctx.closePath();ctx.fill();
    line(x+.2*r,y-h*.35,x+lean,y-h,.7,"#9373544e");
  }

  function spire(x, ground, h, r, ink, near) {
    const crown = ground - h*.54;
    const glow = random() > .33 ? "#efa05f78" : "#b8b2a57a";
    // Несущие грани со сколами, надстройки и шипы, выступающие балконы.
    needle(x,ground,h,r,ink,r*(random()-.5)*.8);
    for(const dir of [-1,1]) {
      needle(x+dir*r*.76,ground,h*(.45+random()*.35),r*.25,ink,dir*r*.72);
      if (r > 9) {
        const y = ground-h*.28;
        ctx.beginPath(); ctx.moveTo(x+dir*r*.8,y);
        ctx.quadraticCurveTo(x+dir*r*2.7,crown,x+dir*r*.92,ground-h*.84);
        ctx.quadraticCurveTo(x+dir*r*2.25,crown,x+dir*r*.75,y-r);
        ctx.fillStyle=ink; ctx.fill();
        line(x+dir*r*.58,ground,x+dir*r*.43,crown,.9,"#42585f80");
      }
    }
    const floorCount = Math.ceil(h/17);
    for(let i=0;i<floorCount;i++) {
      const t = i/floorCount;
      const y = ground - h*.44*t;
      const k = r*(1-t*.58);
      if (random()>.7) {
        ctx.fillStyle=ink;ctx.fillRect(x-k*1.35,y,k*2.7,1.65);
        line(x-k,y+2,x+k,y+2,.5,"#7d756b5a");
      }
      if(near && random()<.72) {
        ctx.fillStyle = glow;
        for(let j=0;j<5;j++)if(random()<.45)ctx.fillRect(x+k*(random()-.5)*1.3,y,.86,1+random()*3.5);
      }
    }
    if (r>8) {
      for(let i=0;i<4;i++) {
        const off=r*(random()-.5);
        line(x+off,ground,x+off*.75,crown+h*.22,random()*1.25,"#252f3a90");
      }
    }
  }

  const planes = [
    [615, 215, 8, "#4c4542", 510], [708, 266, 10, "#323539", 379],
    [783, 340, 16, "#23292f", 254], [882, 355, 22, "#141b20", 194],
    [1116, 482, 34, "#090d11", 128]
  ];
  for (let layer = 0; layer < planes.length; layer++) {
    const [ground,maxH,radius,ink,count] = planes[layer];
    const spans = [];
    const size = width/count;
    ctx.fillStyle=ink; ctx.fillRect(0,ground,width,height);
    for(let i=0;i<count;i++) {
      const x = (i+random())*size;
      const ridge = 0.87+.16*Math.cos(x*.01227)+.14*Math.sin(x*.02148);
      const h = (0.25 + .92*random()**3)*maxH*ridge;
      const r = (random()*.76+.4)*radius;
      const beforeSeed=seed;
      spire(x, ground, h,r,ink,layer>0);
      if(x<r*3 || x>width-r*3) {
        seed=beforeSeed; spire(x+(x<width*.5?width:-width),ground,h,r,ink,layer>0);
      }
      if(h>maxH*.66) spans.push([x,ground-h*(.16+random()*.32)]);
    }
    if (layer >= 1 && spans.length) {
      for(let i=0;i<spans.length;i++) {
        const [x,y]=spans[i], [u,v]=spans[(i+1)%spans.length];
        const w=u-x+(u<x?width:0), h=v-y;
        const top=y+h*.5, thick=layer*1.1;
        const arch=Math.min(125,w*.36);
        for(const shift of u<x ? [0,-width] : [0]) {
          arc(x+shift,y,w,h,top,thick,ink);
          arc(x+shift,y-2,w,h,top-arch*.6,1,ink);
          for(let j=1;j<=3;j++)arc(x+shift,y,w,h,top+arch*j*.36,.68,ink);
          // Подвесы под дугами, опоры и огни.
          ctx.fillStyle=ink;
          for(let k=9;k<w;k+=12) {
            const t=k/w;
            const y0=y+h*t;
            ctx.fillRect(x+shift+k,y0-arch*t*(1-t)*1.2,1.3,arch*t*(1-t)*3.36+1);
          }
        }
      }
    }
    const haze=ctx.createLinearGradient(0,ground-maxH*.87,0,ground);
    haze.addColorStop(0,"#45506600");
    haze.addColorStop(1,layer<3?"#4556603a":"#24303940");
    ctx.fillStyle=haze;
    ctx.fillRect(0,ground-maxH*.87,width,maxH*.87);
  }
}

/** Используем DOM canvas в Chromium и OffscreenCanvas при его наличии. */
export function createCityPanorama(gl) {
  const size = Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const canvas = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(size,size/4) : document.createElement("canvas");
  canvas.width = size; canvas.height = size/4;
  const ctx=canvas.getContext("2d");
  if(!ctx) return null;
  ctx.scale(size/4096,size/4096);
  drawSkyline(ctx,4096,1024);
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D,null);
  canvas.width=canvas.height=1;
  return texture;
}
