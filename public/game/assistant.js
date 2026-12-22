// Which suggestion is on screen, and for how long. The coach supplies ideas in
// order of importance. This shows one of them long enough to read and tap,
// never flashes it, and lets go of what the player does not want. Everything
// is counted in ticks, so a paused match keeps its suggestion.
import {coachPlans,createMemory,remember} from './coach.js'
import {survey} from './town-plan.js'

const every=8         // Ticks between looks.
const opening=30      // Let the player find their feet first.
const sure=2          // Looks in a row before an ordinary idea comes or goes.
const reading=60      // An idea keeps its place this long against a better one.
const patience=450    // Ignored for this long, it makes room for the next one.
const breather=20     // A short rest after something was carried out.
const waves=[600,1800,6000] // Each dismissal buys a longer silence.

export function createAssistant(g,p,{auto=()=>false}={}){
  const memory=createMemory(),quiet=new Map(),waved=new Map()
  let current=null,since=0,misses=0,hopeful='',votes=0
  let next=g.tick+opening
  const ask=options=>coachPlans(g,p,{memory,auto:auto(),skip:id=>quiet.get(id)>g.tick,limit:1,troop:current?.troop,...options})[0]||null
  function show(plan){
    current=plan;since=g.tick
    misses=votes=0;hopeful=''
  }
  // Look again. Returns the suggestion to show, or null for none. With `now`
  // set it answers at once, for a sandbox whose clock stands still.
  function look(now=false){
    if(p.dead||g.winner!==null)return current=null
    if(g.tick<next&&!now)return current
    next=g.tick+every
    const view=survey(g,p)
    remember(memory,view)
    let best=ask({view})
    if(now){
      if(best)show(best)
      else current=null
      return current
    }
    if(current&&best?.id!==current.id){
      // Something else is on top now. The old idea may still be a good one.
      const same=ask({only:current.from}),holds=same?.id===current.id
      const pressing=best?.urgent&&!current.urgent
      if(holds&&!pressing&&(g.tick-since<reading||!best))best=same
      else if(!holds&&++misses<sure&&!pressing)return current
    }
    if(best&&best.id===current?.id){
      misses=votes=0;hopeful=''
      current=best
      if(!best.urgent&&g.tick-since>patience){
        quiet.set(best.id,g.tick+2*patience)
        current=null
      }
      return current
    }
    if(!best)return current=null
    if(hopeful!==best.id){hopeful=best.id;votes=0}
    // Trouble shows at once. Everything else has to hold for two looks.
    if(best.urgent||++votes>=sure)show(best)
    else if(misses>=sure)current=null
    return current
  }
  // The same idea worked out afresh, so its orders match the field right now.
  // It may be off by a soldier or two, but never by the kind of soldier.
  function take(){
    const plan=current&&ask({only:current.from})
    if(plan&&plan.id===current.id&&plan.troop===current.troop)return plan
    current=null
    return null
  }
  // Give the orders time to arrive and to show before raising it again.
  function done(plan){
    quiet.set(plan.id,g.tick+plan.rest)
    waved.delete(plan.id)
    current=null
    misses=votes=0;hopeful=''
    next=g.tick+breather
  }
  function dismiss(){
    if(!current)return
    const {id,urgent}=current,times=waved.get(id)||0
    waved.set(id,times+1)
    quiet.set(id,g.tick+(urgent?300:waves[Math.min(times,waves.length-1)]))
    current=null
    next=g.tick+breather
  }
  // Switched on again, so earlier dismissals no longer count.
  function reset(){
    quiet.clear();waved.clear()
    current=null
    misses=votes=0;hopeful=''
    next=g.tick
  }
  return {look,take,done,dismiss,reset,get current(){return current}}
}
