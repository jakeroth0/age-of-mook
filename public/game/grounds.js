// Field, minimap and atlas share the lawns. Settlement tracks are a
// separate live layer, so the map itself has no premarked routes.
function sports(c){
  // A pair of striped practice lawns with chalk lines, no arena or stands.
  c.save();c.translate(13,40);c.rotate(-.07)
  for(const off of [-4.2,4.2]){
    c.save();c.translate(0,off)
    c.fillStyle='#356d4047';c.fillRect(-6,-3.72,12,7.44)
    c.fillStyle='#eaffbb18'
    for(let i=-6;i<6;i+=2)c.fillRect(i,-3.72,1,7.44)
    c.beginPath();c.rect(-5.8,-3.55,11.6,7.1);c.moveTo(0,-3.55);c.lineTo(0,3.55)
    for(let side of [-1,1]){c.rect(side*5.8,-1.95,-1.75*side,3.9);c.rect(side*5.8,-.89,-.66*side,1.78)}
    c.moveTo(.98,0);c.arc(0,0,.98,0,Math.PI*2);c.strokeStyle='#f6f6d887';c.lineWidth=.095;c.stroke()
    c.restore()
  }
  c.restore()
}

export function drawCampusTurf(c,map){
  if(map==='woods')sports(c)
  if(map!=='campus')return
  c.save()
  c.translate(43,38);c.rotate(-.348)
  c.beginPath();c.ellipse(0,0,16.4,8.8,0,0,2*Math.PI)
  c.fillStyle='#4985483d';c.fill();c.clip()
  c.fillStyle='#aee38220'
  for(let i=-18;i<18;i+=3)c.fillRect(i,-12,1.5,24)
  c.restore()
}

export function paintCampus(c,g,scale,random){
  c.save();c.scale(scale,scale)
  drawCampusTurf(c,g.map)
  c.restore()
  const w=c.canvas.width,p=c.getImageData(0,0,w,w)
  for(let i=0;i<p.data.length;i+=4){
    const v=(random()-.5)*12
    p.data[i]+=v;p.data[i+1]+=v;p.data[i+2]+=v
  }
  c.putImageData(p,0,0)
}
