// Small pointers for somebody who starts with a real match. Each control is
// explained once, at the moment it matters, and never to a player who already
// uses it. They take the place of the assistant's chip for a few seconds, take
// no touches and wait while anything else is speaking.
import {seenHints,markHint} from './first-visit.js'

// "when" has to hold for "wait" milliseconds. "knows" cancels a hint for good.
export const firstHints=[
  {id:'wall',text:'Draw it with one finger, or tap both ends.',wait:250,when:s=>s.walling,knows:s=>s.walls>0},
  {id:'build',text:'Tap clear ground. Striped ground is unexplored.',wait:250,when:s=>s.placing,knows:s=>s.built>0},
  {id:'queue',text:'Tap each stop in turn. Tap Queue again when done.',wait:150,when:s=>s.queued,knows:s=>s.stops>1&&!s.queued},
  {id:'select',text:'Tap where to go, or {x} to let go.',wait:900,when:s=>s.units>0&&!s.aiming&&!s.queued,knows:s=>s.orders>0&&s.released>0},
  {id:'look',text:'Drag to look around. Pinch to zoom.',wait:1800,when:s=>!s.aiming,knows:s=>s.moved},
  {id:'army',text:'Tap Army, then Attack, then a target.',wait:1600,when:s=>s.soldiers>4&&!s.selected&&!s.aiming,knows:s=>s.marshal},
  {id:'town',text:'Your Town Center is idle. Tap Town, then Villager.',wait:9000,when:s=>s.idleTown&&!s.selected&&!s.aiming,knows:s=>s.trained>0}
]
export const reading=6500,glance=1500

export function createHints({known=seenHints(),learn=markHint}={}){
  const held=new Map()
  let active=null,shown=0,last
  const done=id=>{known.add(id);learn(id)}
  // Returns the hint to show, or nothing. Call it a few times a second.
  function update(s){
    const step=last===undefined?0:Math.min(500,Math.max(0,s.now-last))
    last=s.now
    for(const hint of firstHints)if(!known.has(hint.id)&&hint.knows(s)){
      done(hint.id)
      if(active===hint)active=null
    }
    if(active){
      // Whoever has read it, or moved on, will not see it again.
      if(!active.when(s)){
        if(shown>=glance)done(active.id)
        active=null
      }else if(!s.busy){
        shown+=step
        if(shown>=reading){done(active.id);active=null}
      }
    }
    for(const hint of firstHints){
      if(known.has(hint.id)||!hint.when(s)){held.delete(hint);continue}
      if(!held.has(hint))held.set(hint,s.now)
    }
    if(s.busy)return null
    // A question about the thing in hand goes before a general one.
    const next=firstHints.find(hint=>held.has(hint)&&s.now-held.get(hint)>=hint.wait)
    if(next&&(!active||firstHints.indexOf(next)<firstHints.indexOf(active))){active=next;shown=0}
    return active
  }
  return {update,left:()=>firstHints.filter(hint=>!known.has(hint.id)).length}
}

// Watches one match and puts the current hint on the field.
export function hintLine({field,icon,cam,touching,selected,army}){
  const hints=createHints()
  if(!hints.left())return null
  const line=document.createElement('p')
  line.className='first-hint'
  line.hidden=true
  line.setAttribute('role','status')
  field.append(line)
  const tally={orders:0,released:0,stops:0,built:0,walls:0,trained:0,moved:false,marshal:false}
  let held=0,view,travel=0,text=''
  return {
    // Everything the player sends, seen as it goes out.
    did(cmd){
      if(cmd.kind==='train')tally.trained++
      if(!cmd.ids?.length)return
      tally.orders++
      if(cmd.append)tally.stops++
      if(cmd.kind==='build')tally[cmd.type==='wall'||cmd.type==='palisade'?'walls':'built']++
    },
    get visible(){return !line.hidden},
    update(state){
      const units=selected(),count=units.length,force=army()
      if(held&&!count)tally.released++
      held=count
      if(count>2&&count>=force.length*.6&&force.includes(units[0]))tally.marshal=true
      if(touching()&&view)travel+=Math.hypot(cam.x-view.x,cam.y-view.y)+4*Math.abs(Math.log(cam.zoom/view.zoom))
      view={x:cam.x,y:cam.y,zoom:cam.zoom}
      if(travel>1.5)tally.moved=true
      const hint=hints.update({...tally,...state,units:count,soldiers:force.length,now:performance.now()})
      const next=hint?.text||''
      if(next!==text){
        text=next
        line.innerHTML=icon('Pointer')+'<span>'+next.replace('{x}','<b role="img" aria-label="the cross">'+icon('X')+'</b>')+'</span>'
      }
      line.hidden=!hint
    }
  }
}
