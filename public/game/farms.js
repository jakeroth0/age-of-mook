// A two-tile square has a 132 x 68 footprint. Bake the same grain and paths
// for both clients. Only outward faces get split rails, never a shared edge.
export const edges = [[0,-2],[2,0],[0,2],[-2,0]]
const X=33,Y=17
const corners=[[0,-34],[66,0],[0,34],[-66,0]]
const cache=new Map()
function noise(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
}
function line(c,x,y,u,v,col,w){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=w;c.stroke()
}
function dot(c,x,y,w,h,col){
  c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=col;c.fill()
}
function block(c,x,y,rx,ry,col){
  c.beginPath();c.moveTo(x,y-ry);c.lineTo(x+rx,y);c.lineTo(x,y+ry);c.lineTo(x-rx,y)
  c.closePath();c.fillStyle=col;c.fill()
}
function crop(c,stage) {
  const r=noise(249+stage*731)
  // Half a furrow on each side makes a single compact footpath between tiles.
  block(c,0,0,67.4,34.8,'#856038')
  block(c,0,0,66.5,34.2,'#ba925e')
  if(stage!==0)block(c,0,0,62,31.9,'#70512a')
  const soil=['#71471f','#986630','#c18c50','#ecc387','#8a5d35']
  c.save();c.globalAlpha=.47
  for(let i=0;i<1390;i++) {
    const a=(r()-.5)*1.98,b=(r()-.5)*1.98
    c.fillStyle=soil[i%soil.length];c.fillRect((a-b)*X,(a+b)*Y,.55+r()*1.3,.37+r()*.72)
  }
  c.restore()
  if(!stage){
    for(let i=0;i<50;i++){
      const a=r()*1.9-.95,b=r()*1.9-.95
      const x=(a-b)*X,y=(a+b)*Y
      dot(c,x,y,1.34,.76,'#956c46');dot(c,x,y-.35,1.15,.56,'#dbb67a')
    }
    return
  }
  const ripe=stage>=3
  const scale=stage===1?0:ripe?1:.46
  const heads=ripe?['#f7d874','#e5bc51','#db9a2c','#ffe495','#edbc41','#e4ae3e']:['#96a449','#c9bd66','#95a24b','#b9be63']
  const sprigs=[]
  for(let row=0;row<11;row++){
    const a=-.845+row*.169
    const start=(a+.89)*X,top=(a-.89)*Y,end=(a-.89)*X,bottom=(a+.89)*Y
    line(c,start,top,end,bottom,'#46341c',3.3)
    line(c,start,top-.35,end,bottom-.35,ripe?'#a06c24':'#976331',2.7)
    line(c,start,top+.6,end,bottom+.6,'#da9c46',.42)
    if(!scale)continue
    for(let k=0;k<88;k++){
      const b=-.894+k*1.788/88+r()*.024, u=a+(r()-.5)*.102
      const x=(u-b)*X,y=(u+b)*Y
      const stubble=stage===4&&u>.25&&b<-.23
      const h=stubble?1.2:scale*(4.1+1.7*r()+.53*Math.sin(12*u+5*b))
      sprigs.push({x,y,h,d:r()*1.36-.98,shade:heads[Math.floor(r()*heads.length)],stubble})
    }
  }
  sprigs.sort((a,b)=>a.y-b.y)
  c.lineCap='round'
  for(const {x,y,h,d,shade,stubble} of sprigs){
    line(c,x+.38,y,x+d+.34,y-h,'#61401c',1.12)
    line(c,x,y,x+d,y-h,ripe?'#c28d30':'#767826',.91)
    if(stubble)continue
    line(c,x+d,y-h+.8,x+d*1.65,y-h-.65,shade,1.03)
    if(r()<.24)line(c,x+d,y-h+.2,x+d-.3,y-h-1.12,ripe?'#ffe498':'#ccdd80',.56)
  }
  if(stage===4){
    for(const [x,y] of [[37,.3],[33.5,2.2]]){
      dot(c,x+1,y,4,1.3,'#3b281685')
      for(let i=0;i<12;i++){
        const dx=(i-6)*.33
        line(c,x+dx,y,x+dx*1.48,y-6-r()*2,heads[i%heads.length],.92)
      }
      line(c,x-2.2,y-3,x+2.1,y-3.5,'#80512f',1.5)
    }
  }
}
function rail(c,n){
  const [x,y]=corners[n], [a,b]=corners[(n+1)%4]
  const at=t=>[x+(a-x)*t,y+(b-y)*t]
  // A break near each corner gives workers a way in from any direction.
  const u=at(.085), v=at(.908)
  line(c,u[0]+1,u[1]+1,v[0]+1,v[1]+1,'#35220f66',2.2)
  for(const h of [2.1,4.6]){
    line(c,u[0],u[1]-h,v[0],v[1]-h,'#452914',1.39)
    line(c,u[0],u[1]-h-.48,v[0],v[1]-h-.48,'#bf8f54',.71)
  }
  for(const t of [.11,.38,.65,.89]){
    const [i,j]=at(t)
    line(c,i,j,i+3.6,j+.3,'#4328097a',1.68)
    line(c,i,j+.3,i,j-6.4,'#392415',2.1)
    line(c,i-.44,j,i-.44,j-6.3,'#a16b39',1.02)
    dot(c,i,j-6.52,1.04,.53,'#e4bd7d')
  }
}
// IDs 930..934 are a mill yard, tilled earth, green shoots and two grain
// variants. IDs 935..938 are the separate segments of boundary fence.
export function farmArt(index) {
  if(cache.has(index))return cache.get(index)
  const canvas=document.createElement('canvas')
  canvas.width=288;canvas.height=176
  const c=canvas.getContext('2d')
  c.scale(2,2);c.translate(72,46)
  if(index<5)crop(c,index)
  else rail(c,index-5)
  cache.set(index,canvas)
  return canvas
}
function art(c,index,x,y){
  c.drawImage(farmArt(index),x-72,y-46,144,88)
}

// Fields belonging to two different mill grids can meet one tile out of
// alignment. Keep just the exposed halves, in clockwise corner order.
function openRail(local,e,dx,dy){
  const x=e.x+dx,y=e.y+dy
  const neighbor=t=>local.has(e.p+':'+(x-dy*t)+':'+(y+dx*t))
  if(neighbor(0))return 0
  return (neighbor(-.5)?0:1)|(neighbor(.5)?0:2)
}
function railSegment(c,i,x,y,halves){
  if(halves===3)return art(c,5+i,x,y)
  const a=corners[i][0],b=corners[(i+1)%4][0],mid=(a+b)*.5
  const left=(halves===1)===(a<b)
  const start=left?-72:mid,end=left?mid:72
  // The rails are straight in projection. Crop horizontally at the shared
  // midpoint, preserving the full-resolution texture and the field anchor.
  c.drawImage(farmArt(5+i),2*(72+start),0,2*(end-start),176,x+start,y-46,end-start,88)
}
function outline(c,x,y,color,zoom) {
  c.beginPath()
  for(const [a,b] of corners)c.lineTo(x+a,y+b)
  c.closePath();c.strokeStyle=color;c.lineWidth=1.8/zoom;c.stroke()
}
export function farmIcon(c,color){
  art(c,3,0,0)
  outline(c,0,0,color,1)
}
export function plotIndex(e) {
  return e.progress<.44?1:e.progress<1?2:((Math.floor(e.x)*17+Math.floor(e.y)*5)%7<2?4:3)
}
export function paintFarms(c,scene,selected,hover,zoom,colorOf){
  const plots=scene.filter(({e})=>e.type==='farm'||e.type==='mill')
  if(!plots.some(({e})=>e.type==='farm'))return
  const local=new Set(plots.map(({e})=>e.p+':'+e.x+':'+e.y))
  for(const {e,x,y} of plots){
    if(e.type==='farm')art(c,plotIndex(e),x,y)
    else if(plots.some(({e:f})=>f.type==='farm'&&f.p===e.p&&Math.abs(f.x-e.x)<=2&&Math.abs(f.y-e.y)<=2))art(c,0,x,y)
  }
  for(const {e,x,y} of plots)if(e.type==='farm'){
    let marker=false
    for(const [i,[a,b]] of edges.entries()){
      const halves=openRail(local,e,a,b)
      if(!halves)continue
      railSegment(c,i,x,y,halves)
      if(!marker) {
        const [u,v]=corners[i],[s,t]=corners[(i+1)%4]
        const post=(halves&1) ? .38 : .65
        const px=x+u*(1-post)+s*post,py=y+v*(1-post)+t*post
        c.fillStyle='#402919';c.fillRect(px-2.55,py-6.3,5.1,5.5)
        c.fillStyle=colorOf(e.p);c.fillRect(px-2,py-5.8,4,4.4)
        marker=true
      }
    }
  }
  outlineFarms(c,plots,selected,hover,zoom)
}
// Selection follows the pointer, so it is drawn apart from the crops.
export function outlineFarms(c,plots,selected,hover,zoom){
  if(!selected.size&&hover==null)return
  for(const {e,x,y} of plots){
    if(e.type!=='farm')continue
    if(selected.has(e.id)||e.id===hover)outline(c,x,y,selected.has(e.id)?'#fff0b2':'#fffdf2',zoom)
  }
}
