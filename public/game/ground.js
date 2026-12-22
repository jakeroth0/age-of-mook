// The landscape, farms, worn earth and fog change a few times a second at
// most, yet used to be resampled over the whole screen on every frame. Keep
// them as finished squares at the current zoom and copy those pixel for pixel.
// Panning paints only the squares that come into view, and a new farm or a
// moving scout repaints only the part of a square it touches.
export const SIZE=512
// After a zoom or a change of look, replace the old picture a few squares at
// a time.
const PER_FRAME=3

export function createGround(paint){
  let squares=new Map(),zx=0,zy=0,angle=NaN,frame=0,still=0
  // The last complete picture at another zoom, stretched while one is made.
  let old=null,bounds=null
  const spare=[]
  const retire=set=>{for(const art of set.values())spare.push(art)}
  function clear(){
    retire(squares);squares=new Map()
    if(old)retire(old.squares)
    old=null
  }
  // Everything will look different. Keep showing the finished picture until
  // the new one is complete, so the change never holds up a frame.
  function renew(){
    if(!bounds)return clear()
    if(old)retire(old.squares)
    old={squares,zx,zy,...bounds,whole:true}
    squares=new Map();bounds=null
  }
  function canvas(){
    const art=spare.pop()||{sheet:null}
    if(!art.sheet){
      art.sheet=document.createElement('canvas')
      art.sheet.width=art.sheet.height=SIZE
      art.c=art.sheet.getContext('2d',{alpha:false})
    }
    art.l=art.t=0;art.r=art.b=SIZE
    return art
  }
  // A rectangle in projected coordinates, at 1x zoom, whose contents changed.
  function touch(l,t,r,b){
    for(let j=Math.floor(t*zy/SIZE);j<=Math.floor(b*zy/SIZE);j++){
      for(let i=Math.floor(l*zx/SIZE);i<=Math.floor(r*zx/SIZE);i++){
        const art=squares.get(j*4096+i)
        if(!art)continue
        // Whole pixels, with a margin for smoothing at the edge of the change.
        art.l=Math.min(art.l,Math.max(0,Math.floor(l*zx)-i*SIZE-2))
        art.t=Math.min(art.t,Math.max(0,Math.floor(t*zy)-j*SIZE-2))
        art.r=Math.max(art.r,Math.min(SIZE,Math.ceil(r*zx)-i*SIZE+2))
        art.b=Math.max(art.b,Math.min(SIZE,Math.ceil(b*zy)-j*SIZE+2))
      }
    }
  }
  // Paint one rectangle of screen pixels straight from the scene.
  function direct(c,left,top,x,y,w,h){
    if(w<=0||h<=0)return
    c.save()
    c.setTransform(1,0,0,1,0,0)
    c.beginPath();c.rect(x,y,w,h);c.clip()
    c.setTransform(zx,0,0,zy,left,top)
    paint(c,(x-left)/zx,(y-top)/zy,(x+w-left)/zx,(y+h-top)/zy)
    c.restore()
  }
  // Stretch the previous picture and fill in whatever it does not reach.
  // Shared edges land on the same whole pixel, so no seams show.
  function stretch(c,left,top,width,height){
    const kx=zx/old.zx,ky=zy/old.zy
    const x=i=>Math.round(left+i*SIZE*kx),y=j=>Math.round(top+j*SIZE*ky)
    const l=Math.max(0,Math.min(width,x(old.i0))),r=Math.max(l,Math.min(width,x(old.i1+1)))
    const t=Math.max(0,Math.min(height,y(old.j0))),b=Math.max(t,Math.min(height,y(old.j1+1)))
    direct(c,left,top,0,0,width,t)
    direct(c,left,top,0,b,width,height-b)
    direct(c,left,top,0,t,l,b-t)
    direct(c,left,top,r,t,width-r,b-t)
    c.setTransform(1,0,0,1,0,0)
    for(let j=old.j0;j<=old.j1;j++)for(let i=old.i0;i<=old.i1;i++){
      const u=x(i),v=y(j),w=x(i+1)-u,h=y(j+1)-v
      if(u<width&&v<height&&u+w>0&&v+h>0)c.drawImage(old.squares.get(j*4096+i).sheet,u,v,w,h)
    }
  }
  // width and height are backing-store pixels. left and top are whole pixels,
  // so at a resting zoom neither the squares nor their seams are resampled.
  function draw(c,{left,top,sx,sy,turn,width,height}){
    frame++
    if(sx!==zx||sy!==zy||turn!==angle){
      if(turn!==angle)clear()
      else if(bounds){
        // Only a picture that filled the screen is worth stretching.
        if(old)retire(old.squares)
        old={squares,zx,zy,...bounds}
      }else retire(squares)
      squares=new Map();bounds=null
      zx=sx;zy=sy;angle=turn;still=0
    }else still++
    const i0=Math.floor(-left/SIZE),i1=Math.floor((width-left-1)/SIZE)
    const j0=Math.floor(-top/SIZE),j1=Math.floor((height-top-1)/SIZE)
    // The first frame at a new zoom is usually followed by another zoom.
    let room=!still?0:old?PER_FRAME:Infinity,missing=false
    const fresh=[]
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const key=j*4096+i
      let art=squares.get(key)
      if(!art){
        if(room--<=0){missing=true;continue}
        squares.set(key,art=canvas())
        fresh.push(art)
      }
      art.used=frame
      if(art.r<=art.l||art.b<=art.t)continue
      const x=i*SIZE,y=j*SIZE,{c:s,l,t,r,b}=art
      s.save()
      s.setTransform(1,0,0,1,0,0)
      if(l||t||r<SIZE||b<SIZE){s.beginPath();s.rect(l,t,r-l,b-t);s.clip()}
      s.setTransform(zx,0,0,zy,-x,-y)
      paint(s,(x+l)/zx,(y+t)/zy,(x+r)/zx,(y+b)/zy)
      s.restore()
      art.l=art.t=SIZE;art.r=art.b=0
    }
    if(missing){
      // Browsers put off painting a canvas until it is first used. Touch each
      // new square now, under the old picture, instead of all in one frame.
      if(old?.whole)for(const art of fresh)c.drawImage(art.sheet,0,0,1,1,0,0,1,1)
      if(old)stretch(c,left,top,width,height)
      else direct(c,left,top,0,0,width,height)
      if(old?.whole){c.setTransform(1,0,0,1,0,0);return}
    }else{
      bounds={i0,i1,j0,j1}
      if(old){retire(old.squares);old=null}
    }
    c.setTransform(1,0,0,1,0,0)
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const art=squares.get(j*4096+i)
      if(art)c.drawImage(art.sheet,left+i*SIZE,top+j*SIZE)
    }
    // Leave room to look back without holding the whole map in memory.
    const cols=i1-i0+1,rows=j1-j0+1,limit=cols*rows+Math.max(cols,rows)+2
    if(squares.size>limit){
      const idle=[...squares].filter(([,art])=>art.used!==frame).sort((a,b)=>a[1].used-b[1].used)
      for(const [key,art] of idle.slice(0,squares.size-limit)){squares.delete(key);spare.push(art)}
    }
    while(spare.length>(old?limit:4)){const {sheet}=spare.pop();sheet.width=sheet.height=0}
  }
  return {draw,touch,clear,renew}
}
