// Same ground contact and can proportions in the desktop and Windows games.
// Only the pickup has a ring. The label stays upright on a left-facing monk.
let image
export function installRelic(source){
  if(!source.width||!source.height)throw Error('Empty relic texture')
  image=source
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

export function storedRelics(c,n){
  // Rest on the monastery's right-hand entry stair, off the path.
  n=Math.min(n,5)
  for(let i=0;i<n;i++){
    const x=24+(i-(n-1)/2)*5.1
    const y=7-(x-24)*.29
    c.save()
    ellipse(c,x-.4,y,2.6,1,'#1b100f88')
    drawCan(c,x,y,7)
    c.restore()
  }
}
