// While a building is in hand, the ground itself shows where it can go. Land
// that nobody has explored is striped behind a crisp edge. Ground this
// building can never stand on is red and crossed out, so the difference does
// not rest on color alone. Everything else is open, in sight or not.
import {plot} from './defenses.js'
import {X,Y} from './camera.js'

const N=80
// Stripes keep their width on screen at every zoom, and stay on the ground
// while the camera moves.
const sheets=new Map()
function stripes(c,ratio){
  const side=Math.max(8,Math.round(15*ratio))
  let sheet=sheets.get(side)
  if(!sheet){
    sheet=document.createElement('canvas')
    sheet.width=sheet.height=side
    const s=sheet.getContext('2d')
    s.strokeStyle='#6f93ad8c';s.lineWidth=2.2*ratio
    s.beginPath()
    for(const k of [-1,0,1]){s.moveTo(k*side-2,side+2);s.lineTo((k+1)*side+2,-2)}
    s.stroke()
    if(sheets.size>8)sheets.clear()
    sheets.set(side,sheet)
  }
  return c.createPattern(sheet,'repeat')
}

// l, t, r and b bound the part to paint, in projected pixels at 1x zoom.
// Walls can end against solid ground, so for them it is outlined instead.
export function shadePlots(c,plots,{l,t,r,b},zoom,ratio,wall){
  const x0=Math.max(0,Math.floor((l/X+t/Y)/2)-1),x1=Math.min(N-1,Math.ceil((r/X+b/Y)/2)+1)
  const y0=Math.max(0,Math.floor((t/Y-r/X)/2)-1),y1=Math.min(N-1,Math.ceil((b/Y-l/X)/2)+1)
  if(x0>x1||y0>y1)return
  const near=(x,y)=>{
    const u=(x-y)*X,v=(x+y+1)*Y
    return u>l-X-2&&u<r+X+2&&v>t-Y-2&&v<b+Y+2
  }
  const at=(x,y)=>x<0||y<0||x>=N||y>=N?-1:plots[y*N+x]
  // Trace in tiles. The shapes keep their place when the transform is undone,
  // and lines and stripes are then measured in pixels.
  function trace(draw){
    c.save();c.transform(X,Y,-X,Y,0,0);c.beginPath()
    draw()
    c.restore()
  }
  function area(test){
    let found=false
    trace(()=>{
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        if(!test(at(x,y))||!near(x,y))continue
        let end=x+1
        while(end<=x1&&test(at(end,y))&&near(end,y))end++
        c.rect(x,y,end-x,1)
        x=end;found=true
      }
    })
    return found
  }
  function border(test){
    trace(()=>{
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        if(!test(at(x,y))||!near(x,y))continue
        for(const [dx,dy,a,b,u,v] of [[-1,0,0,0,0,1],[1,0,1,0,1,1],[0,-1,0,0,1,0],[0,1,0,1,1,1]]){
          const other=at(x+dx,y+dy)
          if(other<0||test(other))continue
          c.moveTo(x+a,y+b);c.lineTo(x+u,y+v)
        }
      }
    })
  }
  const dark=v=>v===plot.unknown,red=v=>v===plot.taken||!wall&&v===plot.solid,firm=v=>v===plot.solid
  c.save()
  c.lineCap='round'
  if(area(red)){
    c.fillStyle='#a31c0a66';c.fill()
    trace(()=>{
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        if(!red(at(x,y))||!near(x,y))continue
        c.moveTo(x+.5,y+.3);c.lineTo(x+.5,y+.7)
        c.moveTo(x+.3,y+.5);c.lineTo(x+.7,y+.5)
      }
    })
    c.lineWidth=1.8/zoom;c.strokeStyle='#ffe0d4ad';c.stroke()
    border(red)
    c.lineWidth=1.7/zoom;c.strokeStyle='#ffab8fd6';c.stroke()
  }
  if(wall&&area(firm)){
    c.fillStyle='#7fe3f21f';c.fill()
    border(firm)
    c.lineWidth=1.8/zoom;c.strokeStyle='#a9f1fbd0';c.stroke()
  }
  if(area(dark)){
    c.fillStyle='#0b1a27ee';c.fill()
    const {e,f}=c.getTransform()
    c.save();c.setTransform(1,0,0,1,e,f)
    c.fillStyle=stripes(c,ratio);c.fill()
    c.restore()
    border(dark)
    c.lineWidth=4.4/zoom;c.strokeStyle='#07131dcc';c.stroke()
    c.lineWidth=2/zoom;c.strokeStyle='#ffe2a0';c.stroke()
  }
  c.restore()
}
