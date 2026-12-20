// Only show the local construction grid while a blueprint is active. The
// preview has already resolved station snaps, mill rings and wall drags.
// A farm straddles its center in both dimensions. Other sites use odd widths.
export function gridEdges(point,mask,edge){
  const farm=point.type==='farm'
  const span=farm?5:4.5
  const visible=(x,y)=>x>=0&&y>=0&&x<80&&y<80&&mask[Math.floor(x)+Math.floor(y)*80]===2
  for(let i=-span;i<=span;i++){
    const major=farm&&Math.abs(i)%2===1
    for(let j=-span;j<span;j++){
      const d=Math.hypot(i,j+.5)
      const fade=Math.min(1,(span+.25-d)/2.5)
      if(fade<=0)continue
      const level=Math.round(fade*(farm&&!major?3:6))
      if(!level)continue
      const {x,y}=point
      // Check both sides of each segment. A line spanning two cells
      // (half a tile per cell on a farm) needs both halves in sight.
      if(visible(x+i-.25,y+j+.25)&&visible(x+i+.25,y+j+.75))
        edge(x+i,y+j,x+i,y+j+1,level)
      if(visible(x+j+.25,y+i-.25)&&visible(x+j+.75,y+i+.25))
        edge(x+j,y+i,x+j+1,y+i,level)
    }
  }
}

export function constructionGrid(c,point,mask,zoom,sx,sy){
  const bands=Array.from({length:7},()=>[])
  gridEdges(point,mask,(a,b,x,y,level)=>bands[level].push(sx(a,b),sy(a,b),sx(x,y),sy(x,y)))
  c.save()
  c.strokeStyle='#fff1cc'
  c.lineWidth=1.08/zoom
  c.lineCap='round'
  for(let level=1;level<=6;level++){
    const band=bands[level]
    if(!band.length)continue
    c.beginPath()
    for(let i=0;i<band.length;i+=4){
      c.moveTo(band[i],band[i+1]);c.lineTo(band[i+2],band[i+3])
    }
    c.globalAlpha=level*.06
    c.stroke()
  }
  c.restore()
}
