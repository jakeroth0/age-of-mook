import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame, command, tick, buildSite, applyTuning, cost, TYPES} from '../public/game/sim.js'
import {gatherPercent} from '../public/game/economy.js'
import {farmer} from '../public/game/harvest.js'
import {landIds} from '../public/game/lands.js'

const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const until=(g,predicate,n=400)=>{
  for(let i=0;i<n&&!predicate();i++)tick(g)
  assert.ok(predicate(),'timed out at tick '+g.tick)
}
const tile=e=>Math.floor(e.x)+80*Math.floor(e.y)
const at=(g,t)=>g.entities.find(e=>e.type===t)
function walk(g,from){
  const out=new Int16Array(6400).fill(-1),queue=[tile(from)]
  out[queue[0]]=0
  for(const i of queue)for(const j of [i%80?i-1:-1,i%80<79?i+1:-1,i-80,i+80]){
    if(j<0||j>=6400||out[j]>=0||g.blocked[j])continue
    out[j]=out[i]+1;queue.push(j)
  }
  return out
}
const game=(map='campus',count=2)=>createGame({seed:42,map,players:Array.from({length:count},()=>({faction:'husky'}))})
function setup(){
  const g=game(),p=g.players[0],workers=g.entities.filter(e=>e.type==='worker'&&e.p===0)
  const issue=cmd=>assert.equal(command(g,0,cmd),undefined)
  const target=(e,w=workers[0])=>issue({kind:'target',ids:[w.id],target:e.id})
  issue({kind:'stop',ids:workers.map(w=>w.id)})
  const build=(type,point,list=[workers[0]])=>{
    const id=g.next
    issue({kind:'build',type,x:point.x,y:point.y,ids:list.map(w=>w.id)})
    until(g,()=>g.ids[id].progress===1)
    return g.ids[id]
  }
  return {g,p,workers,issue,target,build}
}

test('every town starts with one small vein and berries in sight, and finds the next ones just past it',()=>{
  const every=['campus','pond','woods','valley','river','isles',...landIds]
  for(const map of every)for(let n=2;n<=6;n++)for(const seed of [1,42]){
    const g=createGame({seed,map,players:Array.from({length:n},()=>({faction:'husky'}))})
    for(const [seat,home] of g.starts.entries()){
      const label=map+' '+n+' seats, seat '+seat+' #'+seed,far=e=>Math.hypot(e.x-home.x,e.y-home.y)
      const steps=walk(g,g.entities.find(e=>e.type==='scout'&&e.p===seat))
      const of=(type,from,to)=>g.entities.filter(e=>e.type===type&&far(e)>=from&&far(e)<to)
      const ore=of('gold',0,11),berries=of('food',0,9)
      assert.deepEqual(ore.map(e=>e.amount),[800,800,800],label)
      assert.deepEqual(berries.map(e=>e.amount),[900,900,900],label)
      for(const e of [...ore,...berries]){
        assert.equal(g.masks[seat][tile(e)],2,label)
        assert.equal(g.blocked[tile(e)],0,label)
      }
      // Further out: a second vein, more berries and a herd within a short walk.
      for(const [type,count] of [['gold',3],['food',3],['deer',5]]){
        const next=of(type,11,26).filter(e=>steps[tile(e)]>=0&&steps[tile(e)]<44)
        assert.ok(next.length>=count,label+' has '+next.length+' '+type+' to expand to')
      }
    }
    // The richest veins belong to nobody.
    const rich=g.entities.filter(e=>e.type==='gold'&&e.amount===1200)
    assert.equal(rich.length,n<=2?10:n<=4?20:30,map+' '+n)
    for(const e of rich)assert.ok(g.starts.every(home=>Math.hypot(e.x-home.x,e.y-home.y)>14),map+' '+n)
  }
})

test('villagers carry on at the next deposit nearby, but never cross the map on their own',()=>{
  const g=game('valley'),workers=g.entities.filter(e=>e.type==='worker'&&e.p===0&&e.order.resource==='gold')
  const home=g.starts[0],gold=g.entities.filter(e=>e.type==='gold').sort((a,b)=>Math.hypot(a.x-home.x,a.y-home.y)-Math.hypot(b.x-home.x,b.y-home.y))
  const second=gold.slice(3,6),others=gold.slice(6)
  g.masks[0].fill(1)
  for(const e of gold.slice(0,3))e.amount=e.hp=1
  until(g,()=>workers.every(w=>second.some(e=>e.id===w.order?.target)),900)
  // With only distant veins left they stop and wait for orders.
  for(const e of second)e.amount=e.hp=1
  until(g,()=>second.every(e=>!g.ids[e.id])&&workers.every(w=>!w.order),1200)
  assert.ok(others.every(e=>g.ids[e.id]))
  const target=others[0]
  assert.equal(command(g,0,{kind:'target',ids:workers.map(w=>w.id),target:target.id}),undefined)
  assert.ok(workers.every(w=>w.order.target===target.id))
})

test('a camp on a spare vein starts gold mining, supports tools and respects the dev slider',()=>{
  const {g,p,build,issue}=setup(),deposit=g.entities.find(e=>e.type==='gold')
  const opening=p.gold
  assert.equal(buildSite(g,0,'mill',deposit.x,deposit.y),null)
  const camp=build('mine',deposit)
  until(g,()=>p.gold>opening)
  assert.equal(gatherPercent(g,p,deposit),115)
  const checkRate=rate=>{
    const initial=p.gold*10000+p.bank.gold
    advance(g,100)
    assert.equal(p.gold*10000+p.bank.gold-initial,rate*10000)
  }
  checkRate(11.5)
  issue({kind:'train',id:camp.id,type:'tools'})
  advance(g,TYPES.tools.time)
  checkRate(13)
  applyTuning(g,{'economy.gold':200})
  checkRate(26)
  assert.equal(p.gold+deposit.amount,opening+800-TYPES.tools.gold)
  assert.equal(p.food,280-TYPES.mine.food-TYPES.tools.food)
  assert.equal('stone' in g.players[1],false)
})

test('hunting precedes harvest, yields finite food, and continues to the next deer',()=>{
  const {g,p,build,workers}=setup(),deer=at(g,'deer')
  // Herds graze a short walk away. Bring three of them within sight of town.
  for(const [i,e] of g.entities.filter(e=>e.type==='deer').slice(0,3).entries())
    Object.assign(e,[{x:21.5,y:10.5},{x:22.5,y:11.5},{x:20.5,y:8.5}][i])
  const start=p.food-cost(p,'mill').food
  build('mill',deer)
  assert.equal(gatherPercent(g,p,deer),115)
  until(g,()=>deer.shots===1)
  assert.equal(p.food,start)
  assert.ok(g.fx.some(e=>e.type==='arrow'&&e.targetId===deer.id))
  until(g,()=>deer.hunted)
  assert.equal(deer.amount,350)
  advance(g,100)
  assert.ok(p.food>start)
  assert.equal(deer.amount+p.food-start,350)
  deer.hp=deer.amount=1
  until(g,()=>workers[0].order?.target!==deer.id)
  assert.equal(g.ids[deer.id],undefined)
  assert.equal(g.ids[workers[0].order.target].type,'deer')
  assert.equal(workers[0].order.resource,'food')
})

test('a single farmer tends each renewable field and retasking releases it immediately',()=>{
  const {g,p,build,workers,issue,target}=setup()
  const start=p.food,gold=p.gold
  assert.equal(cost(p,'farm').gold,50)
  const farm=build('farm',{x:15.5,y:19.5},workers.slice(0,3))
  advance(g,100)
  assert.equal(p.gold,gold-50)
  assert.equal(p.food-start,12)
  assert.equal(farm.hp,farm.maxHp)
  assert.equal(workers.filter(w=>w.order?.target===farm.id).length,1)
  const original=farmer(g,farm), other=workers.find(w=>w!==original)
  assert.ok(command(g,0,{kind:'target',ids:[other.id],target:farm.id}))
  issue({kind:'stop',ids:[original.id]})
  advance(g,100)
  assert.equal(p.food-start,12)
  target(farm,other)
  until(g,()=>p.food>start+12)
  assert.equal(farmer(g,farm),other)
  build('mill',{x:18.5,y:19.5},[original])
  assert.equal(gatherPercent(g,p,farm),115)
  const total=p.food
  advance(g,200)
  assert.ok(p.food-total>=27)
  farm.hp=0
  const end=p.food
  advance(g,80)
  assert.equal(p.food,end)
  assert.equal(other.order,null)
})

test('queued work supersedes automatic farming and a repaired field resumes production',()=>{
  const {g,issue,workers}=setup(),ids=[workers[0].id],farmID=g.next
  issue({kind:'build',type:'farm',x:15.5,y:19.5,ids})
  issue({kind:'target',ids,target:at(g,'gold').id,append:true})
  const farm=g.ids[farmID]
  until(g,()=>farm.progress===1)
  tick(g)
  assert.equal(workers[0].order.resource,'gold')
  assert.equal(farmer(g,farm),undefined)
  farm.hp-=10
  issue({kind:'target',ids,target:farm.id})
  until(g,()=>farm.hp===farm.maxHp)
  assert.equal(farmer(g,farm),workers[0])
})

test('bots pay for farms, hunt deer and mine gold in a live skirmish',()=>{
  const g=game('valley')
  g.players[0].bot=true
  // Keep a peaceful test opponent out of the economy experiment.
  const home=at(g,'keep')
  const target=g.entities.find(e=>e.type==='keep'&&e.p===1)
  target.hp=target.maxHp=1000000
  const nearby=g.entities.filter(e=>e.type==='deer'&&Math.hypot(e.x-home.x,e.y-home.y)<26)
  until(g,()=>g.players[0].gold>150&&nearby.some(e=>e.hunted),4200)
  until(g,()=>g.entities.some(e=>e.type==='farm'&&e.p===0&&e.progress===1&&farmer(g,e)),6400)
})

test('a computer sitting on a pile of gold sends nearly everyone for food',()=>{
  // Three Sacred Sites and a few relics pay gold with nobody mining.
  const split=gold=>{
    const g=game('valley'),p=g.players[0]
    p.bot=true
    // The stores are set every tick, so nothing it buys changes the picture.
    for(let i=0;i<600;i++){p.food=100;p.gold=gold;tick(g)}
    const kinds=g.entities.filter(e=>e.type==='worker'&&e.p===0&&e.order?.kind==='gather').map(e=>e.order.resource)
    return kinds.filter(r=>r==='food').length/kinds.length
  }
  const calm=split(200),rich=split(3000)
  assert.ok(calm<.75,'usual share '+calm)
  assert.ok(rich>=.8,'share with a pile of gold '+rich)
})
