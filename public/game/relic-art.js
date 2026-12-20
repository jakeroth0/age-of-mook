// Same ground contact and can proportions in the desktop and Windows games.
// Only the pickup has a ring. The label stays upright on a left-facing monk.
let image
const shrines=new Map()
export function installRelic(source){
  if(!source.width||!source.height)throw Error('Empty relic texture')
  image=source
  shrines.clear()
}
if(typeof Image!=='undefined'){
  const source=new Image()
  source.onload=()=>installRelic(source)
  source.src='/relic.webp'
}

function ellipse(c,x,y,w,h,fill,edge,stroke){
  c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2)
  if(fill){c.fillStyle=fill;c.fill()}
  if(edge){c.strokeStyle=edge;c.lineWidth=stroke;c.stroke()}
}

// A small fallback keeps pickups visible before the image finishes decoding.
export function drawCan(c,x,y,h,mirror=false){
  const w=image?h*image.width/image.height:h*.54
  c.save();c.translate(x,y)
  if(mirror)c.scale(-1,1)
  if(image){
    c.imageSmoothingEnabled=true
    c.imageSmoothingQuality='high'
    c.drawImage(image,-w/2,-h,w,h)
  }else{
    c.fillStyle='#12579d';c.fillRect(-w/2,-h*.95,w,h*.94)
    c.fillStyle='#4aa5ee';c.fillRect(-w*.37,-h*.92,w*.18,h*.84)
    c.fillStyle='#e4f5ff'
    for(const d of [.68,.49])c.fillRect(-w*.37,-h*d,w*.74,h*.12)
    ellipse(c,0,-h*.95,w*.46,h*.058,'#ebf8ff')
    ellipse(c,0,-h*.05,w*.46,h*.04,'#abbfcd')
  }
  c.restore()
}

export function drawRelic(c){
  c.save()
  // A dark under-stroke keeps the narrow gold rim legible over pale roads.
  ellipse(c,0,0,10,4.2,'#30221345','#3a2416c7',2.1)
  ellipse(c,0,0,10,4.2,null,'#fed37d',1.15)
  ellipse(c,-2.1,-.24,7.1,2.28,'#23151272')
  ellipse(c,0,-.25,4.8,1.5,'#1c1418aa')
  drawCan(c,0,0,15)
  c.restore()
}

// Centreline of the painted portal, threshold, sunlit stone, dressed
// face, shadow and roof. These materials stay fixed when the cloth changes.
const portals={
  mooks: [-11,13,'#ffeac4','#cba387','#775442','#a34f29'],
  burd:  [-19,13,'#fff4d8','#bcaea4','#60544e','#3a4358',.87],
  mooch: [-12,13,'#ffe8ae','#d69d64','#86552d','#bd8020'],
  salmon:[-16,12,'#fff0c6','#cfb99a','#665044','#2e6e60'],
  husky: [-9,12,'#ecd098','#a66e43','#51352b','#393545'],
  josh:  [-22,13,'#d5c6ab','#736e65','#312931','#373341',.87],
  davis: [-21,13,'#ffe8ba','#bd8867','#733d30','#495137',.88],
  plain: [0,10,'#ffe9c1','#c2a184','#685042','#66503a']
}

// A stepped high altar, with two lower chapels on either side. The first
// relic is centred beneath the rose window. Each additional one gets its
// own plinth following the angle of the stairs.
function sanctuary(c,n,[x,y,light,stone,shade,roof,scale=1]){
  c.translate(x,y)
  const wash=(x,y,u,v,...colors)=>{
    const g=c.createLinearGradient(x,y,u,v)
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col))
    return g
  }
  function face(fill,...p){
    c.beginPath();c.moveTo(p[0],p[1])
    for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.closePath();c.fillStyle=fill;c.fill()
  }
  const gold=['#693816','#c88028','#fff0a8','#d79c41','#854b15','#f5c773','#663005']
  function shaft(u,v,w,h,colors=gold){
    c.fillStyle=wash(u-w/2,0,u+w/2,0,...colors)
    c.fillRect(u-w/2,v,w,h)
  }
  function tier(w,h,top,front,side){
    const corner=w*.69, slope=w*.097,depth=w*.27
    face(side,corner,slope,w,-depth,w,h-depth,corner,h+slope)
    face(front,-w,-slope,corner,slope,corner,h+slope,-w,h-slope)
    face(top,-w,-slope,-corner,-depth-slope,w,-depth,corner,slope)
  }
  function plinth(u,v,w,height){
    c.save();c.translate(u,v)
    ellipse(c,-1,-1,w*1.18,w*.25,'#2412037d')
    const metal=wash(-w,0,w,0,...gold)
    const stonework=wash(-w,0,w,0,light,stone,light,stone)
    for(let i=0;i<3;i++){
      c.translate(0,-1.15)
      tier(w-i*.78,1.3,light,stonework,shade)
      face('#4222107d',-w+i*.78,1.1-w*.097,w*.69-i*.5,1.1+w*.097,w*.69-i*.5,1.35+w*.097,-w+i*.78,1.35-w*.097)
    }
    c.translate(0,-2.6)
    tier(w*.78,2.8,shade,shade,'#30221e')
    for(let j=-2;j<=2;j++){
      const a=w*(j*.24-.12)
      shaft(a,1+a*.12,w*.05,1.5)
    }
    c.translate(0,-1.05)
    tier(w*.91,1.16,'#ffdf88',metal,'#714117')
    c.translate(0,-.83)
    tier(w*.97,.87,stonework,light,shade)
    ellipse(c,-.8,-1.2,w*.64,w*.15,'#422311a8')
    ellipse(c,0,-1.2,w*.55,w*.12,'#221308d9')
    drawCan(c,0,-1.1,height)
    c.restore()
  }

  // Recessed pointed vault, stone archivolts and gold leaf around a dark
  // interior. Keep the roof and finial below the existing stained glass.
  c.save();c.scale(scale,scale)
  ellipse(c,-3,-2,16,3.6,'#24130350')
  face(shade,0,-46,5,-48,16,-37,16,-6,12,-1,1,-8)
  face(wash(3,-46,15,-35,roof,'#201a17'),0,-46,5,-47,17,-36,12,-34)
  for(let i=1;i<12;i+=1.6){
    face('#f1d39355',i,i-46,i+5,i-47,i+5,i-46.67,i,i-45.62)
    face('#1b100d88',i,i-46,i+5,i-47,i+5,i-47.3,i,i-46.25)
  }
  for(const [r,top,color] of [
    [13,-46,shade],[12.5,-45.7,light],[11.8,-44.9,stone],
    [11,-44,shade],[10.5,-43.5,'#ffe096'],[10,-42.8,'#995511'],
    [9.55,-42.2,'#423022'],[9,-41.8,'#221511']
  ]){
    c.beginPath();c.moveTo(-r,-4)
    c.lineTo(-r,-31)
    c.bezierCurveTo(-r,-36,-r*.48,top+4,0,top)
    c.bezierCurveTo(r*.48,top+4,r,-36,r,-31)
    c.lineTo(r,-3);c.closePath()
    c.fillStyle=color;c.fill()
  }
  const glow=c.createRadialGradient(0,-28,1,0,-28,14)
  glow.addColorStop(0,'#fff9ce');glow.addColorStop(.61,'#ffc65aaf');glow.addColorStop(1,'#c8650900')
  c.fillStyle=glow;c.fillRect(-14,-42,28,28)
  for(let k=-6;k<=6;k++){
    c.save();c.translate(0,-30);c.rotate(k*.21)
    face('#fff0aaab',-.5,0,0,-(k%2?8.8:10.5),.5,0)
    c.restore()
  }
  for(const dir of [-1,1]){
    const u=dir*11.7
    shaft(u,-31,3.9,27,[shade,light,stone,shade])
    for(let j=-28;j<-9;j+=3.5){
      c.fillStyle='#3c211657';c.fillRect(u-1.95,j,3.9,.34)
      c.fillStyle='#ffefd36e';c.fillRect(u-1.95,j+.34,3.9,.21)
    }
    shaft(u-.55,-31,1.9,26,[shade,light,light,stone,shade])
    for(const h of [-33,-31,-9,-7])shaft(u,h,4.8,1.36)
    face(light,u-2.1,-33,u,-41,u+2.1,-33)
    face(shade,u,-41,u+2.1,-33,u,-33)
    shaft(u,-42,.64,3)
    ellipse(c,u,-41.7,.7,.8,'#f9cc71','#784c22',.28)
  }
  c.restore()
  for(let i=n-1;i>0;i--){
    const dir=i%2?1:-1, outer=i>2
    const u=dir*((outer?32:18)-(1-scale)*10)
    const v=(outer?1:2)+u*.095
    plinth(u,v,outer?8.1:8.7,outer?18:21)
  }
  c.scale(scale,scale)
  plinth(0,1,13.8,28)
}

export function storedRelics(c,n,faction){
  if(!n)return
  n=Math.min(n,5)
  if(!Object.hasOwn(portals,faction))faction='plain'
  const key=faction+':'+n
  let tile=shrines.get(key)
  if(!tile){
    tile=document.createElement('canvas')
    tile.width=408;tile.height=192
    // Supersample the fine label and the stonework once per arrangement.
    const work=document.createElement('canvas')
    work.width=816;work.height=384
    const ctx=work.getContext('2d')
    ctx.setTransform(6,0,0,6,408,240)
    sanctuary(ctx,n,portals[faction])
    tile.getContext('2d').drawImage(work,0,0,408,192)
    shrines.set(key,tile)
  }
  c.drawImage(tile,-68,-40,136,64)
}
