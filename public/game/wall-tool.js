// Drawing a wall takes one drag, or a click at each end. Mouse and touch share
// these rules. The first end is only a mark, and nothing is paid until the
// second one is chosen.
import {isFence,fenceAt} from './defenses.js'
import {placementInfo} from './placement.js'

const width=80
const tile=q=>Math.floor(q.x)+width*Math.floor(q.y)

export function wallTool({g,pid,ui,world,armed,fog,cancelDrag,refresh,sfx}){
  const cam=world.camera
  // The face of a wall covers the near half of the tile behind it. Aiming
  // at the wall itself joins it, for either end of a new line.
  function point(pos){
    const seen=fog(),cursor=world.screen(pos.x,pos.y)
    const known=(x,y)=>x>=0&&y>=0&&x<width&&y<width?seen[tile({x,y})]:0
    const fence=(x,y)=>{
      const e=known(x,y)&&fenceAt(g,pid,tile({x,y}))
      return e&&(e.plan||known(x,y)===2)?e:null
    }
    if(fence(pos.x,pos.y))return pos
    let best=pos,rise=26
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      const e=fence(pos.x+dx,pos.y+dy)
      if(!e||!isFence(e.type))continue
      const foot=world.screen(e.x,e.y),up=(foot.y-cursor.y)/cam.zoom
      if(up<=0||up>=rise||Math.abs(foot.x-cursor.x)>20*cam.zoom)continue
      best={x:e.x,y:e.y};rise=up
    }
    return best===pos&&!ui.wallStart&&!ui.wallAnchor?explored(pos,known):best
  }
  // A finger often lands just past the edge of the explored land. Start the
  // wall on the last tile that has been seen.
  function explored(pos,known){
    if(known(pos.x,pos.y))return pos
    let best=pos,gap=6
    for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){
      const x=Math.floor(pos.x)+dx+.5,y=Math.floor(pos.y)+dy+.5,d=(x-pos.x)**2+(y-pos.y)**2
      if(d<gap&&known(x,y)){best={x,y};gap=d}
    }
    return best
  }
  // What a click or a release here means: a start to mark, a line to build or
  // a reason to refuse. A drag that ends where it began was a click after all.
  function choose({x,y},append){
    if(ui.wallAnchor)ui.wallStart=ui.wallAnchor
    else if(ui.wallStart&&tile(ui.wallStart)===tile({x,y}))ui.wallStart=null
    return placementInfo(g,pid,{...ui,mouse:{x,y},append},fog())
  }
  function mark(at){
    ui.wallAnchor={x:at.x,y:at.y}
    ui.marker={...ui.wallAnchor,time:performance.now(),color:'#8ce8ef'}
    sfx('tap')
    refresh()
  }
  // A line cut short by a second finger, or let go outside the field, keeps
  // its start. The player can move the camera and then pick the end.
  function hold(from){
    if(!from||ui.wallAnchor)return
    const plan=placementInfo(g,pid,{...ui,wallStart:null,mouse:from},fog())
    if(plan.step==='start'&&!plan.reason)mark(plan.point)
  }
  // Escape, a right-click and Cancel first let go of the start of a wall,
  // then put the tool away.
  function back(){
    if(!armed()||!ui.wallStart&&!ui.wallAnchor)return false
    cancelDrag()
    ui.wallAnchor=null
    sfx('cancel')
    refresh()
    return true
  }
  // Tiles are larger on screen when zoomed in, and so is a slip of the hand.
  // A click that rolls less than this many pixels is not a drag. The far end
  // follows the pointer sooner, since its line is already in view.
  const slop=touch=>ui.wallAnchor?(touch?9:5):Math.max(touch?16:7,12*cam.zoom)
  return {point,choose,mark,hold,back,slop}
}
