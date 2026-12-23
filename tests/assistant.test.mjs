import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,cost,place,tick,updateSight} from '../public/game/sim.js'
import {coachPlans,createMemory,remember,landmarkPlan} from '../public/game/coach.js'
import {createAssistant} from '../public/game/assistant.js'
import {createAutoHelp} from '../public/game/auto-help.js'
import {survey} from '../public/game/town-plan.js'
import {landmarkChoices} from '../public/game/landmarks.js'

const icons=new Set(['Sword','Shield','BowArrow','Swords','Target','Hammer','Pickaxe','Trophy','House','UserRound','Castle','Compass','Wheat','Sparkles','Anvil','Coins'])
function match({faction='mooks',rival='burd',bot=false,map='campus',seed=11,difficulty='easy'}={}){
  const g=createGame({seed,map,landmarks:true,objectives:true,difficulty,players:[{name:'You',faction},{name:'Rival',faction:rival,bot}]})
  const p=g.players[0],home=g.starts[0]
  const put=(type,pid,dx,dy,more={})=>Object.assign(place(g,type,pid,home.x+dx,home.y+dy),more)
  return {g,p,home,put,own:type=>g.entities.filter(e=>e.p===0&&e.type===type)}
}
const ids=plans=>plans.map(a=>a.id)

test('every suggestion can be carried out as offered, for the price it names',()=>{
  const kinds=new Set()
  for(const [map,faction,rival,seed] of [['campus','mooks','josh',17],['river','davis','mooks',18],['isles','husky','mooch',19]]){
    const {g,p}=match({map,faction,rival,seed,bot:true}),memory=createMemory()
    const auto=createAutoHelp(g,0,cmd=>assert.equal(command(g,0,cmd),undefined,JSON.stringify(cmd)))
    const quiet=new Map()
    while(g.tick<3600&&g.winner===null&&!p.dead){
      tick(g);auto.tick()
      if(g.tick%25)continue
      const view=survey(g,p)
      remember(memory,view)
      const [plan]=coachPlans(g,p,{memory,view,limit:1,auto:true,skip:id=>quiet.get(id)>g.tick})
      if(!plan)continue
      kinds.add(plan.id.split('-')[0])
      quiet.set(plan.id,g.tick+plan.rest)
      assert.ok(plan.title.length<=30&&(plan.short||plan.title).length<=23,plan.title)
      assert.ok(plan.why.length<=36&&plan.detail.length<=90,plan.why+' / '+plan.detail)
      assert.ok(icons.has(plan.icon)&&plan.label&&plan.rest>0,plan.id)
      assert.ok(plan.orders.length<=8,'one upload holds eight orders')
      const before={food:p.food,gold:p.gold}
      let orders=plan.orders
      if(plan.open){
        const type=landmarkChoices(g,p)[0]
        assert.deepEqual(plan.price,cost(p,type))
        orders=landmarkPlan(g,p,type).orders
      }else assert.ok(plan.done&&orders.length)
      for(const cmd of orders)assert.equal(command(g,0,cmd),undefined,plan.id+' '+JSON.stringify(cmd))
      assert.deepEqual({food:before.food-p.food,gold:before.gold-p.gold},{food:plan.price.food,gold:plan.price.gold},plan.id)
    }
    assert.ok(p.age>=2,'following the assistant reaches Age II')
  }
  for(const kind of ['scout','barracks','troops','advance'])assert.ok(kinds.has(kind),kind)
})

test('the assistant moves the miners on before the first vein is empty, and only to a vein it has seen',()=>{
  for(const map of ['ranges','hills','campus']){
    const {g,p,home,put}=match({map,seed:5}),memory=createMemory()
    const far=e=>Math.hypot(e.x-home.x,e.y-home.y),veins=g.entities.filter(e=>e.type==='gold').sort((a,b)=>far(a)-far(b))
    const plan=()=>coachPlans(g,p,{memory,limit:20})
    p.food=600
    assert.ok(!ids(plan()).includes('expand'),map+' has plenty of gold at home')
    for(const e of veins.slice(0,3))e.amount=e.hp=200
    assert.ok(!ids(plan()).includes('expand'),map+' knows no other vein')
    // Without a scout there is no way to find one, so the next idea is to train one.
    const scout=g.entities.find(e=>e.type==='scout'&&e.p===0)
    scout.hp=0;tick(g)
    assert.match(plan().find(a=>a.id==='new-scout').why,/gold/)
    put('scout',0,veins[3].x-home.x,veins[3].y-home.y);updateSight(g)
    const next=plan().find(a=>a.id==='expand')
    assert.ok(next,map+' '+ids(plan()))
    assert.equal(next.point.type,'gold')
    assert.ok(far(next.point)>11&&far(next.point)<26,map)
    assert.ok(next.title.length<=23&&next.why.length<=36&&next.detail.length<=90,next.detail)
    const [cmd]=next.orders
    assert.equal(cmd.type,'mine')
    assert.ok(cmd.ids.length>=3)
    assert.equal(command(g,0,cmd),undefined)
    for(let i=0;i<420;i++)tick(g)
    const camp=g.entities.find(e=>e.type==='mine'&&e.p===0)
    assert.equal(camp?.progress,1,map)
    assert.ok(cmd.ids.every(id=>g.ids[id].order?.resource==='gold'),map+' crew stays to mine')
    assert.ok(!ids(plan()).includes('expand'),map+' the new camp counts')
  }
})

test('a tap trains the soldiers it promised, whatever the rival fields meanwhile',()=>{
  const {g,p,put}=match(),helper=createAssistant(g,p,{auto:()=>true})
  p.age=2;p.cap=60;p.food=p.gold=600
  for(const [type,dx,dy] of [['barracks',-6,3],['range',6,3],['stable',0,7]])put(type,0,dx,dy)
  put('mill',0,-4,-5);put('mine',0,5,-5);put('house',0,-8,-3)
  // Leave nothing better to say than which soldiers to train.
  let plan
  for(let i=0;i<4000&&plan?.id!=='troops';i++){
    g.tick++
    plan=helper.look()
    if(plan&&plan.id!=='troops')helper.done(plan)
  }
  assert.equal(plan?.id,'troops')
  const {troop}=plan,wave=troop==='rider'?'spear':'rider'
  assert.ok(plan.orders.every(o=>o.type===troop))
  for(let i=0;i<12;i++)put(wave,1,14+i*.4,14)
  g.masks[0].fill(2)
  for(let i=0;i<40&&helper.current?.id==='troops';i++){
    g.tick++
    helper.look()
    if(helper.current?.id==='troops')assert.equal(helper.current.troop,troop)
  }
  const sent=helper.current?.id==='troops'&&helper.take()
  if(sent)assert.ok(sent.orders.every(o=>o.type===troop))
  // Fresh eyes answer what is on the field now.
  const [fresh]=coachPlans(g,p,{memory:(()=>{const m=createMemory();remember(m,survey(g,p));return m})(),only:'troops',limit:1})
  assert.equal(fresh.id,'troops')
  // Not possible any more, so nothing else goes out in its place.
  for(const b of g.entities)if(b.p===0&&b.type===({spear:'barracks',archer:'range',rider:'stable'})[troop])b.queue=[{type:troop,left:9,total:9}]
  if(helper.current?.id==='troops')assert.equal(helper.take(),null)
})

test('suggestions read only what this seat can see and change nothing',()=>{
  const {g,p,put}=match(),memory=createMemory()
  for(let i=0;i<10;i++)put('spear',0,3+i*.5,-4)
  updateSight(g)
  const ask=()=>coachPlans(g,p,{memory,limit:20})
  const before=structuredClone(g),plans=ask()
  assert.ok(plans.length>1)
  assert.deepEqual(g,before)
  // A whole rival army and a relic out in the fog make no difference.
  const far=g.starts[1]
  for(let i=0;i<12;i++)place(g,'rider',1,far.x-4+i*.5,far.y-5)
  place(g,'relic',-1,far.x-6,far.y-6)
  g.players[1].food=9000
  assert.deepEqual(ask(),plans)
  // In plain sight they matter.
  g.masks[0].fill(2)
  remember(memory,survey(g,p))
  assert.notDeepEqual(ids(ask()),ids(plans))
})

test('nothing on offer eats into the savings for the next age',()=>{
  const {g,p,put,own}=match()
  for(let i=0;i<9;i++)put('worker',0,-4+i*.6,5)
  put('barracks',0,7,0)
  own('scout')[0].hp=0
  const price=cost(p,'landmark2a')
  Object.assign(p,{food:price.food-20,gold:price.gold,cap:40})
  updateSight(g)
  for(const plan of coachPlans(g,p,{limit:20}))
    assert.ok(!plan.price.food&&!plan.price.gold,plan.id+' spends the savings')
  p.food=price.food
  assert.equal(coachPlans(g,p,{limit:1,auto:true})[0].id,'advance-2')
})

test('a raid comes first: soldiers defend, villagers hide without them, and errands wait',()=>{
  const {g,p,put,own}=match()
  const raiders=[0,1,2].map(i=>put('rider',1,4+i*.6,4))
  updateSight(g)
  let [plan]=coachPlans(g,p,{limit:9})
  assert.equal(plan.id,'shelter')
  assert.equal(plan.urgent,true)
  assert.deepEqual(plan.orders.map(o=>[o.kind,o.target]),[['target',own('keep')[0].id]])
  assert.ok(plan.orders[0].ids.length<=7)
  const guards=[0,1,2,3,4,5].map(i=>put('spear',0,-5+i*.6,-5))
  const plans=coachPlans(g,p,{limit:9})
  assert.equal(plans[0].id,'defend')
  assert.deepEqual([...plans[0].orders[0].ids].sort(),guards.map(e=>e.id).sort())
  assert.ok(!ids(plans).some(id=>/scout|station|gather|build/.test(id)),ids(plans).join())
  // Everybody is already on the way.
  for(const cmd of plans[0].orders)assert.equal(command(g,0,cmd),undefined)
  assert.notEqual(coachPlans(g,p,{limit:9})[0]?.id,'defend')
  for(const e of raiders)e.hp=0
  assert.ok(!ids(coachPlans(g,p,{limit:9})).includes('shelter'))
})

test('Auto-help work is not suggested twice',()=>{
  const {g,p,own}=match()
  command(g,0,{kind:'stop',ids:own('worker').map(w=>w.id)})
  p.cap=p.pop+1
  const all=ids(coachPlans(g,p,{limit:20})),rest=ids(coachPlans(g,p,{limit:20,auto:true}))
  for(const id of ['house','idle','train-worker']){
    assert.ok(all.includes(id),id)
    assert.ok(!rest.includes(id),id)
  }
})

function staged(options){
  const m=match(options),assistant=createAssistant(m.g,m.p,{auto:()=>true})
  // Advance the clock without the simulation, looking as often as the game does.
  const wait=n=>{
    const seen=[]
    for(let i=0;i<n;i++){m.g.tick++;assistant.look();seen.push(assistant.current?.id??null)}
    return seen
  }
  return {...m,assistant,wait}
}

test('a suggestion waits for a second look, stays put, and makes room when ignored',()=>{
  const {assistant,wait,g}=staged()
  assert.ok(wait(29).every(id=>id===null),'the first seconds are quiet')
  const seen=wait(60),first=seen.find(Boolean)
  assert.equal(first,'scout')
  const from=seen.indexOf(first)
  assert.ok(from>=8,'seen on two looks')
  assert.ok(seen.slice(from).every(id=>id===first),'no flicker')
  const later=wait(600)
  assert.ok(later.lastIndexOf('scout')<470,'an ignored idea steps aside')
  assert.ok(later.some(id=>id&&id!=='scout'),'and the next one gets its turn')
  g.winner=1
  assert.equal(assistant.look(),null)
})

test('trouble shows at once and each dismissal buys a longer silence',()=>{
  const {assistant,wait,put,g,p}=staged()
  wait(60)
  assert.equal(assistant.current.id,'scout')
  assistant.dismiss()
  assert.equal(assistant.current,null)
  assert.ok(!wait(590).includes('scout'))
  assert.ok(wait(60).includes('scout'))
  assistant.dismiss()
  assert.ok(!wait(1700).includes('scout'))
  for(let i=0;i<4;i++)put('spear',0,-6+i*.6,-4)
  for(let i=0;i<3;i++)put('rider',1,4+i*.6,4)
  updateSight(g)
  const alarm=wait(8)
  assert.equal(alarm.at(-1),'defend',alarm.join())
  p.dead=true
  assert.equal(assistant.look(),null)
})

test('a tap uses the state of that moment, or nothing at all',()=>{
  const {assistant,wait,own,g}=staged()
  wait(60)
  const plan=assistant.take()
  assert.equal(plan.id,'scout')
  assert.deepEqual(plan.orders[0].ids,[own('scout')[0].id])
  for(const cmd of plan.orders)assert.equal(command(g,0,cmd),undefined)
  assistant.done(plan)
  assert.equal(assistant.current,null)
  assert.ok(!wait(280).includes('scout'),'it does not repeat itself')
  const next=staged()
  next.wait(60)
  next.own('scout')[0].hp=0
  assert.equal(next.assistant.take(),null)
  assert.equal(next.assistant.current,null)
})

test('a sandbox whose clock stands still gets its answer at once',()=>{
  const {assistant,own}=staged()
  assert.equal(assistant.look(true)?.id,'scout')
  own('scout')[0].hp=0
  assert.notEqual(assistant.look(true)?.id,'scout')
})
