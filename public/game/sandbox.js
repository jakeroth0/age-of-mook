// Only the offline launcher makes these worlds. Neither a lobby config nor
// a serialized game or order can give an existing match sandbox controls.
import { createGame, TYPES, POP_LIMIT, statsFor, place, clean, updateSight } from './sim.js'
import { ageFor, finishUpgrade } from './progression.js'
import { isLandmark } from './landmarks.js'

const worlds=new WeakMap()
const kinds=kind=>Object.keys(TYPES).filter(t=>TYPES[t].kind===kind)
export const sandboxUnits=Object.freeze(kinds('unit'))
export const sandboxBuildings=Object.freeze(kinds('building').filter(t=>t!=='keep'&&t!=='monument'&&!isLandmark(t)))
export const isSandbox=g=>worlds.has(g)
const ok=message=>({ok:true,message})
const fail=message=>({ok:false,message})

function setAI(g,enabled){
  g.sandbox.ai=enabled
  for(const p of g.players)p.bot=p.id!==0&&enabled
}

function setReveal(g,enabled){
  const state=worlds.get(g)
  if(enabled===g.sandbox.reveal)return
  // Revealing the arena temporarily must not discover the whole map
  // permanently. Keep the explored terrain from before the toggle.
  if(enabled)state.fog=g.masks[0].slice()
  else g.masks[0].set(state.fog)
  g.sandbox.reveal=enabled
  updateSight(g)
}

export function createSandbox(config,{ai=false,reveal=true}={}){
  const g=createGame({...config,objectives:false})
  worlds.set(g,{spawned:new WeakSet()})
  g.sandbox={ai:false,reveal:false}
  for(const p of g.players)p.cap=POP_LIMIT
  setAI(g,ai===true)
  setReveal(g,reveal===true)
  return g
}

// Plan the whole squad before committing anything. In particular, a click
// near a shoreline or a full camp cannot leave a half-spawned army behind.
const offsets=[]
for(let dy=-10;dy<=10;dy++)for(let dx=-10;dx<=10;dx++){
  const d=dx*dx+dy*dy
  if(d<=100)offsets.push({dx,dy,d})
}
offsets.sort((a,b)=>a.d-b.d)
const inside=n=>Number.isFinite(n)&&n>=0&&n<80
function positions(g,type,x,y,count){
  const {radius,kind}=TYPES[type],building=kind==='building'
  const edge=building?Math.floor(radius):0
  const spots=[]
  for(const {dx,dy,d} of offsets){
    if(building&&d>9)break
    const a=Math.floor(x)+dx+.5,b=Math.floor(y)+dy+.5
    if(a<radius||b<radius||a+radius>80||b+radius>80)continue
    let blocked=false
    for(let j=-edge;j<=edge;j++)for(let i=-edge;i<=edge;i++){
      const tile=Math.floor(a)+i+80*(Math.floor(b)+j)
      if(g.blocked[tile]||(building&&g.tiles[tile]==='bridge'))blocked=true
    }
    if(blocked)continue
    const overlaps=(e,r)=>Math.abs(e.x-a)<radius+r&&Math.abs(e.y-b)<radius+r
    if(spots.some(s=>overlaps(s,radius)))continue
    if(g.entities.some(e=>e.hp>0&&overlaps(e,TYPES[e.variant||e.type].radius)))continue
    spots.push({x:a,y:b})
    if(spots.length===count)return spots
  }
}

function spawn(g,p,{type,x,y,count=1}){
  const unit=sandboxUnits.includes(type)
  if(!unit&&!sandboxBuildings.includes(type))return fail('Select a unit or building')
  if(!inside(x)||!inside(y))return fail('Choose a point on the map')
  if(!Number.isInteger(count)||count<1||count>(unit?50:1))return fail(unit?'Choose 1–50 units':'Place one building at a time')
  if(unit&&p.pop+p.reserved+count>POP_LIMIT)return fail('Population limit reached. Clear a squad or choose fewer units.')
  const spots=positions(g,type,x,y,count)
  if(!spots)return fail('Not enough clear ground here. Try a more open spot.')
  const ids=spots.map(pos=>{
    const e=place(g,type,p.id,pos.x,pos.y)
    if(unit)p.pop++
    else e.completedTick=g.tick
    worlds.get(g).spawned.add(e)
    return e.id
  })
  updateSight(g)
  return {...ok('Placed '+count+' × '+TYPES[type].name),ids}
}

function clear(g){
  const {spawned}=worlds.get(g)
  let n=0
  for(const e of g.entities)if(spawned.has(e)){e.hp=0;n++}
  // Sheltered villagers are absent from both the live list and ID index.
  for(const w of Object.values(g.sheltered)){
    if(!spawned.has(w))continue
    const tc=g.ids[w.sheltered]
    tc.garrison=tc.garrison.filter(id=>id!==w.id)
    delete g.sheltered[w.id]
    g.players[w.p].pop--
    n++
  }
  // Shared cleanup restores building footprints, releases population and
  // production reservations, and drops any relics on the ground.
  clean(g)
  updateSight(g)
  return ok(n?'Cleared '+n+' spawned units and buildings':'Nothing to clear')
}

function advance(g,p,{age,branch=0}){
  if(![2,3,4].includes(age)||![0,1].includes(branch))return fail('Choose an age and a clan path')
  if(age<=p.age)return fail('Already at this age or higher')
  if(g.entities.some(e=>e.p===p.id&&isLandmark(e.type)&&e.progress<1))return fail('Finish or cancel your landmark first')
  if(g.entities.some(e=>e.p===p.id&&e.queue?.some(job=>ageFor[job.type])))return fail('Finish or cancel the queued age advancement first')
  for(const [type,target] of Object.entries(ageFor)){
    if(target>p.age&&target<=age)finishUpgrade(g,p,{type,branch},statsFor)
  }
  updateSight(g)
  return ok('Advanced to Age '+['','','II','III','IV'][age])
}

function heal(g,p){
  p.cooldown=0
  if(p.book)Object.assign(p.book,{mana:4+p.age,regen:0,lock:0,cycle:0})
  for(const e of [...g.entities,...Object.values(g.sheltered)]){
    if(e.p!==p.id||e.hp<=0||e.progress<1)continue
    Object.assign(e,{hp:e.maxHp,stun:0,delay:0,hit:-100})
  }
  return ok('Healed army and buildings. Cooldowns reset.')
}

export function sandboxAction(g,action){
  if(!isSandbox(g)||g.winner!==null)return fail('Available in offline sandbox only')
  if(!action||typeof action!=='object')return fail('Choose a sandbox action')
  const {kind,pid,enabled}=action
  if(kind==='clear')return clear(g)
  if(kind==='ai'||kind==='reveal'){
    if(typeof enabled!=='boolean')return fail('Choose on or off')
    if(kind==='ai')setAI(g,enabled)
    else setReveal(g,enabled)
    return ok((kind==='ai'?'Computer control':'Reveal map')+(enabled?' on':' off'))
  }
  const p=Number.isInteger(pid)&&g.players[pid]
  if(!p||p.dead)return fail('Select a side')
  if(kind==='spawn')return spawn(g,p,action)
  if(kind==='heal')return heal(g,p)
  if(kind==='age')return advance(g,p,action)
  if(kind==='resources'){
    for(const key of ['food','wood','gold','stone'])p[key]+=10000
    return ok('+10,000 of each resource')
  }
  return fail('Unknown sandbox action')
}
