// Deep forest: great crowns pressed together over dark undergrowth. Each picture
// is put together once from the trees already painted for the battlefield, so
// both belong to the same woods. Broad dark crowns and no way between them tell
// it apart from the single trees anybody can walk through.
import {bareFigure} from './muster.js'
import {drawSprite} from './sprites.js'
import {rows,copies,DENSITY} from './crag-frames.js'

const kinds=[
  {h:28,w:88,below:24,count:5},
  {h:47,w:92,below:24,count:5},
  {h:67,w:104,below:26,count:7},
  {h:84,w:116,below:27,count:7}
]
const size=rows(kinds,928)
let sheet,drawn
// Put together when the first forest is painted, and once more if that was
// before the painted trees had arrived.
export const treesHere=()=>!!bareFigure({type:'wood',tree:'oak'},'')
export const thicket={kinds,sheet(level){
  if(!sheet||!drawn&&treesHere()){
    if(typeof document==='undefined')return
    drawn=treesHere()
    sheet=copies(compose())
  }
  return sheet(level)
}}
function compose(){
  const all=document.createElement('canvas')
  all.width=size[0];all.height=size[1]
  const c=all.getContext('2d')
  for(const [k,kind] of kinds.entries())for(const [v,[left,top,w,h]] of kind.frames.entries()){
    c.drawImage(clump(k,v,kind,w,h),left,top)
  }
  return all
}
// One tree, planted at its foot. The crown alone makes a bush.
function tree(c,species,x,y,h,flip,crown){
  const e={type:'wood',tree:species,id:0,artPose:0},art=bareFigure(e,'')
  c.save()
  c.translate(x,y)
  if(flip)c.scale(-1,1)
  if(art){
    const k=h/-art.y
    if(crown){
      // Leave the trunk out and rest the leaves on the ground.
      const {img}=art,part=.68
      c.drawImage(img,0,0,img.width,img.height*part,-art.w*k*.62,-h,art.w*k*1.24,h*1.12)
    }else c.drawImage(art.img,art.x*k*1.12,art.y*k,art.w*k*1.12,art.h*k)
  }else{
    c.scale(h/62,h/62)
    drawSprite(c,e)
  }
  c.restore()
}
function clump(k,v,kind,w,h){
  const layer=document.createElement('canvas')
  layer.width=w;layer.height=h
  const c=layer.getContext('2d')
  c.imageSmoothingQuality='high'
  c.setTransform(DENSITY,0,0,DENSITY,w/2,kind.h*DENSITY)
  let seed=k*97+v*31+5
  const rand=()=>((seed=Math.imul(seed^seed>>>13,0x5bd1e995)+0x3c6ef372>>>0)/4294967296)
  const side=v%2?-1:1,H=kind.h
  const species=k&&v===kind.count-1?'autumn':k>1&&v>=kind.count-3?'':'oak'
  if(!k){
    tree(c,'oak',-14*side,4,H*(.78+rand()*.1),side<0,true)
    tree(c,'oak',13*side,7,H*(.8+rand()*.16),side>0,true)
  }else{
    if(species==='')tree(c,'',-17*side,-4,H*.84,false)
    tree(c,species,(species?2:9)*side,3,H*(species?1:.98),side<0)
    tree(c,'oak',20*side,9,H*(k>1?.4:.5),side>0,true)
    tree(c,'oak',-21*side,8,H*(k>1?.36:.46),side<0,true)
  }
  // Little light reaches the ground between the trunks.
  c.globalCompositeOperation='source-atop'
  const dim=c.createLinearGradient(0,-H,0,14)
  dim.addColorStop(0,'rgba(20,44,18,.1)');dim.addColorStop(.42,'rgba(12,32,16,.24)')
  dim.addColorStop(.8,'rgba(9,20,11,.66)');dim.addColorStop(1,'rgba(12,18,9,.8)')
  c.fillStyle=dim;c.fillRect(-w,-h,w*2,h*2)
  // The same soft shadow the rocks have.
  const out=document.createElement('canvas')
  out.width=w;out.height=h
  const o=out.getContext('2d')
  o.setTransform(DENSITY,0,0,DENSITY,w/2,kind.h*DENSITY)
  for(const [y,rx,ry,ink] of [[0,kind.w*.45,17,.75],[-H*.3,kind.w*.43,H*.4,.5]]){
    o.save();o.translate(0,y);o.scale(rx,ry)
    const g=o.createRadialGradient(0,0,.2,0,0,1)
    g.addColorStop(0,'rgba(16,24,11,'+ink+')');g.addColorStop(.6,'rgba(16,24,11,'+ink*.66+')');g.addColorStop(1,'rgba(16,24,11,0)')
    o.fillStyle=g;o.fillRect(-1,-1,2,2);o.restore()
  }
  o.setTransform(1,0,0,1,0,0)
  o.drawImage(layer,0,0)
  return out
}
