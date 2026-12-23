// The sheet of rocks. Sizes are field pixels at 1x zoom: how tall a rock stands
// above the middle of its tile, how wide its picture is and what hangs below
// the middle. Shared by the game and scripts/crags.mjs, which paints the sheet.
export const DENSITY=2
export function rows(kinds,width){
  let x=0,y=0,row=0
  for(const kind of Object.values(kinds)){
    const w=kind.w*DENSITY,h=(kind.h+kind.below)*DENSITY
    kind.frames=Array.from({length:kind.count},()=>{
      if(x+w>width){x=0;y+=row;row=0}
      const at=[x,y,w,h]
      x+=w;row=Math.max(row,h)
      return at
    })
  }
  return [width,y+row]
}
export const crags={
  low:{w:102,h:31,below:30,count:7},
  mid:{w:110,h:47,below:31,count:6},
  high:{w:124,h:68,below:33,count:7},
  tall:{w:134,h:94,below:34,count:7},
  peak:{w:176,h:130,below:38,count:4}
}
export const SHEET=rows(crags,1660)

// The same picture at full, half, quarter size and so on. Painting from the nearest
// larger copy keeps a zoomed-out landscape clean and quick. A smaller copy is
// only made once the camera is far enough away to need it.
export function copies(image){
  const list=[image]
  return level=>{
    while(list.length<=level){
      const from=list.at(-1),small=document.createElement('canvas')
      small.width=Math.ceil(from.width/2);small.height=Math.ceil(from.height/2)
      const c=small.getContext('2d')
      c.imageSmoothingQuality='high'
      c.drawImage(from,0,0,from.width/2,from.height/2)
      list.push(small)
    }
    return list[level]
  }
}
