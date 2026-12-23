// What a player hears from where the camera is. It reads the match once per
// tick and only ever talks to the speakers: no order, no draw from the seeded
// random numbers and no mark on an entity comes from here.
import {TYPES} from './sim.js'
import {CARDS} from './cards.js'
import {isFence} from './defenses.js'
import {yields} from './harvest.js'

const N=80
const cell=e=>Math.floor(e.x)+N*Math.floor(e.y)
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
// The buildings that shake the ground when they fall, as on screen.
const grand=type=>type==='keep'||type==='castle'||type==='monument'||type==='university'||type.startsWith('landmark')
const timber=new Set(['palisade','gate','house','farm','mill','lumber','mine','workshop','stable','range','market','post'])
const clanCues=new Set(['cookie','note','charge','crag','tony','faultfire','golf'])
const mounted=new Set(['rider','scout','trader'])

export function createEarshot({g,pid,world,sound,clanSound,sfx,clans}){
  const p=g.players[pid]
  const heard=new WeakSet(),clanTimes=Object.create(null)
  const water=[]
  g.tiles?.forEach((tile,i)=>{if(tile==='water')water.push({x:i%N+.5,y:Math.floor(i/N)+.5})})
  let standing=[],felling=new Map(),horn=-1000,birds=g.tick+20,hoofs=0
  let w=1,h=1,close=1

  // Full level on screen, softer toward the rim, silent one screen away.
  // Standing farther back makes every single blow smaller.
  function place(x,y){
    const q=world.screen(x,y),u=2*q.x/w-1,v=2*q.y/h-1,out=Math.max(Math.abs(u),Math.abs(v))-1
    const gain=out<=0?1-.3*Math.min(1,Math.hypot(u,v)/1.2):.55*Math.max(0,1-out/1.1)**1.6
    return {pan:clamp(u,-1,1)*.72,gain:gain*close,far:out>.06,out}
  }
  const seenBy=fog=>e=>fog[cell(e)]===2

  function attacks(fog){
    let combat=false
    const blows=[]
    for(const fx of g.fx){
      if(heard.has(fx))continue
      heard.add(fx)
      const own=fx.p===pid,visible=fog[cell(fx)]===2
      if(fx.type==='trade'||fx.type==='notice')continue
      if(fx.type==='build'){
        if(own&&!isFence(fx.eType)&&fx.eType!=='farm'){
          const at=place(fx.x,fx.y)
          sound.play('complete',{...at,far:false,gain:Math.max(.42,at.gain)})
        }
        continue
      }
      // Include our own skirmishes off screen, but never reveal a fight in fog.
      if(!own&&!visible)continue
      const at=place(fx.x,fx.y),onScreen=at.out<=0
      if(fx.type==='death'){fall(fx,at);combat=true;continue}
      if(!own&&!onScreen&&at.gain<.02)continue
      if(fx.type==='spell'){if(own||onScreen)clanSound(CARDS[fx.card].school.toLowerCase()+'Rune');continue}
      combat=true
      const dog=fx.type==='hit'&&g.players[fx.p]?.faction==='josh'&&mounted.has(fx.eType)
      const key=dog?'tony':fx.charge?'charge':fx.type
      const power=Object.hasOwn(clans,key)
      if(!power&&at.gain<.02)continue
      if(!power&&key!=='peanut'){
        // Josh's terriers are light on their feet. A ram is not.
        const type=dog?'hit':fx.type==='hit'&&(mounted.has(fx.eType)||fx.eType==='siege')?fx.eType==='siege'?'ram':fx.eType:key
        const wall=fx.targetType&&TYPES[fx.targetType]?.kind==='building'
        blows.push({type,at,flight:(fx.flight||3.5)/10,target:wall&&fx.type==='hit'?timber.has(fx.targetType)?'timber':'stone':undefined})
      }
      if(!power&&(!onScreen||!clanCues.has(key)))continue
      if(!own&&!onScreen)continue
      if(g.tick-(clanTimes[key]??-100)<(key==='note'?2:key==='tony'?24:9))continue
      clanTimes[key]=g.tick
      clanSound(key)
    }
    // Nearest first, so a crowded tick keeps what the player is looking at.
    blows.sort((a,b)=>b.at.gain-a.at.gain)
    for(const {type,at,flight,target} of blows.slice(0,14))
      sound.impact(type,at.pan,1,{gain:at.gain,far:at.far,flight,target})
    return combat
  }

  // A building only comes down with a crash if somebody knocked it over. An
  // owner who cancels a foundation takes the stones back quietly.
  function fall(fx,at){
    const type=fx.eType,kind=TYPES[type]?.kind
    if(kind==='unit'){
      if(type==='siege')sound.play('collapse',{...at,gain:at.gain*.42,rate:1.45})
      return
    }
    const b=standing.find(e=>e.type===type&&e.x===fx.x&&e.y===fx.y&&e.hp<=0)
    if(type==='farm'||b&&(b.progress<.35||!(b.hurt>=g.tick-4)&&!g.players[b.p].dead))return
    const own=fx.p===pid?Math.max(at.gain,.3):at.gain
    if(isFence(type))sound.play(timber.has(type)?'collapse':'crumble',{...at,gain:at.gain*(timber.has(type)?.5:.85),rate:timber.has(type)?1.35:1.08})
    else if(grand(type))sound.play('collapse-large',{...at,gain:own})
    else sound.play('collapse',{...at,gain:own,rate:type==='house'?1.14:.96})
  }

  function life(fog){
    const seen=seenBy(fog),jobs=[],flames=[],riders=[],trees=new Map()
    let fighting=0
    const next=[]
    for(const e of g.entities){
      if(e.p<0)continue
      const kind=TYPES[e.type].kind
      if(kind==='building'){
        next.push(e)
        if(e.progress===1&&e.hp<.4*e.maxHp&&e.hp>0&&!isFence(e.type)&&e.type!=='farm'&&seen(e))flames.push(e)
        continue
      }
      if(e.type==='worker'){
        if(e.order?.kind==='clear'){
          const tree=g.ids[e.order.target]
          if(tree)trees.set(tree.id,tree)
        }
        if(e.hit===g.tick&&!e.moving&&e.order&&seen(e))jobs.push(e)
      }else if(g.tick-e.hit<14&&seen(e))fighting++
      if(e.moving&&(e.type==='rider'||e.type==='trader')&&seen(e))riders.push(e)
    }
    standing=next
    for(const [id,tree] of felling)if(!g.ids[id]&&!trees.has(id)&&seen(tree)){
      const at=place(tree.x,tree.y)
      sound.play('tree-fall',{...at,rate:.94+Math.random()*.12})
    }
    felling=trees
    work(jobs)
    gallop(riders)
    return {flames,fighting}
  }
  const tools={gold:'pick',stone:'pick',wood:'chop',food:'harvest'}
  function work(jobs){
    const blows=[]
    for(const e of jobs){
      const {kind,source,target}=e.order
      // Hunters shoot, and their arrows are heard as arrows.
      if(kind==='gather'&&source==='deer')continue
      const node=g.ids[target]
      const name=kind==='build'?'hammer':kind==='clear'?'chop':kind==='gather'?tools[e.order.resource||node&&yields(node.type)]:null
      if(!name)continue
      const at=place(e.x,e.y)
      if(at.out<=0)blows.push({name,...at})
    }
    blows.sort((a,b)=>b.gain-a.gain)
    // Two at a time is a busy yard. Ten is a machine.
    for(const {name,gain,pan} of blows.slice(0,2))
      sound.play(name,{gain:gain*(.8+Math.random()*.35),pan,rate:.94+Math.random()*.13,delay:Math.random()*.08})
  }
  function gallop(riders){
    if(g.tick<hoofs||!riders.length)return
    let total=0,side=0,best=0
    for(const e of riders){
      const at=place(e.x,e.y)
      if(at.out>0)continue
      total++;side+=at.pan;best=Math.max(best,at.gain)
    }
    if(!total)return
    hoofs=g.tick+7
    sound.play('hooves',{gain:best*Math.min(1.5,.4+.24*Math.log2(total)),pan:side/total,rate:.95+Math.random()*.1})
  }

  function surroundings(flames,fighting,combat){
    const levels={wind:{level:clamp(1.15-.45*close,.4,1),pan:0}}
    // Fire is loudest over the building that burns. Several add up slowly.
    let heat=0,side=0
    for(const e of flames){
      const {gain,pan}=place(e.x,e.y),power=gain*gain*(1.3-e.hp/e.maxHp)
      heat+=power;side+=power*pan
    }
    if(heat>.002)levels.fire={level:Math.min(1,.62*Math.sqrt(heat)),pan:side/heat}
    let wet=0,shore=0
    if(water.length){
      const {x,y}=world.camera
      for(const q of water){
        const d=(q.x-x)**2+(q.y-y)**2
        if(d>110)continue
        const {gain,pan}=place(q.x,q.y)
        wet+=gain;shore+=gain*pan
      }
      if(wet>.5)levels.water={level:Math.min(1,(wet/46)**.7),pan:shore/wet*.8}
    }
    if(fighting>9)levels.crowd={level:clamp(((fighting-9)/70)**.6*(.55+.45*close),0,1),pan:0}
    sound.surround(levels)
    if(g.tick>=birds){
      birds=g.tick+35+Math.random()*120
      if(!combat&&!fighting)sound.play('birds',{gain:.35+Math.random()*.65,pan:Math.random()*1.5-.75})
    }
  }

  let combat=false
  return {
    tick(fog){
      if(globalThis.document?.hidden)return
      const size=world.size()
      w=Math.max(1,size.clientWidth);h=Math.max(1,size.clientHeight)
      close=clamp(world.camera.zoom**.55,.58,1.22)
      const fight=attacks(fog)
      const {flames,fighting}=life(fog)
      combat=fight||fighting>0
      if(g.tick%3===0)surroundings(flames,fighting,combat)
      sound.update(g.tick,fight||g.entities.some(e=>e.p===pid&&e.hurt>=g.tick-2))
    },
    // A horn for a raid on the town. Soldiers in a fight the player is
    // already watching only get the short notes.
    alarm(e,priority=1){
      const {out}=place(e.x,e.y),town=priority>=2
      if(town&&(out>0||priority>=4)&&g.tick-horn>=250&&sound.signal('raid')){horn=g.tick;return}
      sfx('alert')
    },
    age(){
      if(!sound.signal('age'))sfx('ready')
    },
    over(won){
      if(!sound.signal(won?'victory':'defeat'))sfx(won?'won':'lost')
    }
  }
}
