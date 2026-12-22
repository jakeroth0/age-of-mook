import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createAutoHelp} from '../public/game/auto-help.js'
import {createAutoVillagers} from '../public/game/auto-villagers.js'
import {villagerGoal} from '../public/game/town-plan.js'
import {stateDigest} from '../public/game/network.js'
import {command,cost,createGame,place,tick,updateSight} from '../public/game/sim.js'

function setup({faction='mooks',on=()=>true,pid=0,bot=false,send,...options}={}){
  const g=createGame({seed:42,map:'campus',landmarks:true,objectives:true,
    players:[0,1].map(id=>({name:'P'+id,faction:id===pid?faction:'burd',bot:id===pid&&bot}))})
  const p=g.players[pid],home=g.starts[pid],orders=[]
  const issue=cmd=>assert.equal(command(g,pid,cmd),undefined,JSON.stringify(cmd))
  const help=createAutoHelp(g,pid,cmd=>{orders.push({tick:g.tick,...cmd});send?send(cmd):issue(cmd)},{on,...options})
  const own=type=>g.entities.filter(e=>e.p===pid&&e.type===type&&e.hp>0)
  const step=n=>{for(let i=0;i<n;i++){tick(g);help.tick()}}
  const put=(type,dx,dy,more={})=>Object.assign(place(g,type,pid,home.x+dx,home.y+dy),more)
  // What the owner does by hand goes to the match and is seen by the helper.
  const manual=cmd=>{issue(cmd);help.manual(cmd)}
  return {g,p,home,help,orders,own,step,put,issue,manual,keep:own('keep')[0]}
}
const idle=w=>!w.order&&!w.pending?.length

test('left alone, a town keeps growing: villagers train, houses go up and nobody stands around',()=>{
  const s=setup()
  let longest=0
  const since=new Map()
  for(let i=0;i<1800;i++){
    s.step(1)
    for(const w of s.own('worker')){
      if(!idle(w))since.set(w.id,s.g.tick)
      longest=Math.max(longest,s.g.tick-(since.get(w.id)??s.g.tick))
    }
    assert.ok(s.p.pop+s.p.reserved<s.p.cap||s.p.reserved===0||s.own('house').length,'never stuck without housing')
  }
  assert.equal(s.own('worker').length,villagerGoal(1))
  assert.ok(s.own('house').length>=1&&s.own('house').every(b=>b.progress===1))
  assert.ok(longest<40,'idle for '+longest+' ticks')
  const jobs=r=>s.own('worker').filter(w=>w.order?.resource===r).length
  assert.ok(jobs('food')>jobs('gold')&&jobs('gold')>=3)
  // It stops there and saves up.
  const count=s.orders.length
  s.step(300)
  assert.ok(s.orders.length-count<=4)
  assert.ok(s.p.food>300)
})

test('switched off, for a computer player or after the battle it never sends anything',()=>{
  for(const [options,change] of [[{on:()=>false},()=>{}],[{bot:true},()=>{}],[{},s=>{s.p.dead=true}],[{},s=>{s.g.winner=1}]]){
    const s=setup(options)
    s.issue({kind:'stop',ids:s.own('worker').map(w=>w.id)})
    change(s)
    for(let i=0;i<200;i++){s.g.tick++;s.help.tick()}
    assert.deepEqual(s.orders,[])
  }
})

test('orders are few, spaced out and never repeated while an answer is on its way',()=>{
  const s=setup({send(){}})
  s.issue({kind:'stop',ids:s.own('worker').map(w=>w.id)})
  const before=structuredClone(s.g)
  for(let frame=0;frame<5;frame++)s.help.tick()
  assert.deepEqual(s.g,before,'looking changes nothing')
  for(let i=0;i<60;i++){s.g.tick++;for(let frame=0;frame<6;frame++)s.help.tick()}
  const byTick=Map.groupBy(s.orders,o=>o.tick),times=[...byTick.keys()].sort((a,b)=>a-b)
  assert.ok(times.every((t,i)=>!i||t-times[i-1]>=5),'at most two looks a second')
  assert.ok([...byTick.values()].every(list=>list.length<=4))
  const trained=s.orders.filter(o=>o.kind==='train').map(o=>o.tick)
  assert.ok(trained.length>=2&&trained.every((t,i)=>!i||t-trained[i-1]>=30))
})

test('the owner comes first: moved and selected villagers rest, a cancelled one pauses training',()=>{
  const held=new Set(),s=setup({holding:id=>held.has(id)})
  s.step(5)
  const [a,b,c]=s.own('worker')
  s.manual({kind:'move',ids:[a.id],x:a.x+1,y:a.y})
  s.manual({kind:'stop',ids:[b.id]})
  held.add(c.id)
  s.issue({kind:'stop',ids:[c.id]})
  s.step(100)
  for(const w of [a,b,c])assert.ok(idle(w),'left where its owner wants it')
  s.step(120)
  for(const w of [a,b,c])assert.ok(!idle(w),'but not forgotten')
  // A job from the owner is never replaced.
  const vein=s.g.entities.find(e=>e.type==='gold'&&e.amount>0)
  s.manual({kind:'target',ids:[a.id],target:vein.id})
  s.step(100)
  assert.equal(a.order.target,vein.id)
  while(!s.keep.queue.length)s.step(1)
  s.manual({kind:'cancel',id:s.keep.id,type:'worker'})
  const from=s.g.tick
  s.step(550)
  assert.ok(!s.orders.some(o=>o.kind==='train'&&o.tick>from))
  s.step(120)
  assert.ok(s.orders.some(o=>o.kind==='train'&&o.tick>from))
})

test('forgotten foundations are finished, walls a few sections at a time, but not under fire',()=>{
  const s=setup()
  s.p.gold=s.p.food=0
  const open=(m,type,dx,dy)=>{const b=m.put(type,dx,dy,{progress:.3});b.hp=Math.round(b.maxHp*.3);return b}
  const sites=[open(s,'house',7,1),open(s,'barracks',-7,2)]
  for(let i=0;i<4;i++)sites.push(open(s,'palisade',-3+i,-7))
  updateSight(s.g)
  s.step(60)
  assert.ok(s.orders.some(o=>o.target===sites[0].id),'a house has its own, quicker rule')
  assert.ok(!s.orders.some(o=>o.target===sites[1].id),'its owner may still come back to it')
  s.step(900)
  for(const b of sites)assert.equal(b.progress,1,b.type)
  const wall=s.orders.filter(o=>sites.slice(2).some(b=>b.id===o.target))
  assert.equal(new Set(wall.map(o=>o.ids[0])).size,1,'one villager takes the whole stretch')
  const t=setup(),camp=open(t,'barracks',9,0)
  const foe=place(t.g,'rider',1,camp.x+2,camp.y)
  updateSight(t.g)
  for(let i=0;i<200;i++){t.g.tick++;t.help.tick()}
  assert.ok(foe.hp>0&&!t.orders.some(o=>o.target===camp.id))
})

test('training leaves the savings for the next age alone',()=>{
  const s=setup(),price=cost(s.p,'landmark2a')
  s.step(3)
  s.keep.queue.length=0
  Object.assign(s.p,{food:price.food-10,gold:price.gold,reserved:0})
  s.help.tick()
  for(let i=0;i<60;i++){s.g.tick++;s.help.tick()}
  assert.ok(!s.orders.some(o=>o.kind==='train'&&o.tick>3))
  s.p.food=price.food+cost(s.p,'worker').food
  s.step(6)
  assert.ok(s.orders.some(o=>o.kind==='train'&&o.tick>3))
})

test("Salmon's own switch goes on training where Auto-help stops, and they never double up",()=>{
  let perk
  const s=setup({faction:'salmon',busyKeep:id=>perk.enabled(id)})
  perk=createAutoVillagers(s.g,0,s.issue)
  perk.toggle(s.keep.id)
  Object.assign(s.p,{cap:60})
  for(let i=0;i<2400;i++){
    if(s.p.food<200)s.p.food=200
    s.step(1);perk.tick()
    assert.ok(s.keep.queue.length<=1)
  }
  assert.ok(s.own('worker').length>villagerGoal(1))
  assert.ok(!s.orders.some(o=>o.kind==='train'))
})

test('with Auto-help on for one player, both machines still play the same match',()=>{
  const start=()=>createGame({seed:7,map:'river',landmarks:true,objectives:true,format:'2v2',
    players:['mooks','burd','husky','josh'].map((faction,i)=>({name:'P'+i,faction,bot:i>1,team:i%2+1}))})
  const phone=start(),desktop=start(),wire=[]
  // Orders travel through the relay and run on both machines three ticks later.
  const help=createAutoHelp(phone,0,cmd=>wire.push({at:phone.tick+3,cmd:JSON.parse(JSON.stringify(cmd))}))
  for(let i=0;i<2400;i++){
    for(const g of [phone,desktop]){
      for(const {at,cmd} of wire)if(at===g.tick)command(g,0,cmd)
      tick(g)
    }
    // The other machine draws nothing from it and never hears of the setting.
    if(!wire.some(o=>o.at>=phone.tick))help.tick()
    if(i%150===0)assert.equal(stateDigest(phone),stateDigest(desktop),'tick '+phone.tick)
  }
  assert.ok(wire.length>10)
  assert.equal(JSON.stringify(phone),JSON.stringify(desktop))
  assert.ok(phone.entities.filter(e=>e.p===0&&e.type==='worker').length>5)
})
