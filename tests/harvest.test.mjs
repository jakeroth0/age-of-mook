import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame, command, tick, buildSite, applyTuning, cost, TYPES} from '../public/game/sim.js'
import {gatherPercent} from '../public/game/economy.js'
import {farmer} from '../public/game/harvest.js'

const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const until=(g,predicate,n=400)=>{
  for(let i=0;i<n&&!predicate();i++)tick(g)
  assert.ok(predicate(),'timed out at tick '+g.tick)
}
const tile=e=>Math.floor(e.x)+80*Math.floor(e.y)
const at=(g,t)=>g.entities.find(e=>e.type===t)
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

test('every starting seat has three visible gold veins and three huntable deer regardless of terrain',()=>{
  for(const map of ['campus','pond','woods','valley','river','isles'])for(let n=2;n<=6;n++){
    const g=game(map,n)
    for(const [seat,home] of g.starts.entries()){
      const nearby=g.entities.filter(e=>Math.hypot(e.x-home.x,e.y-home.y)<9)
      for(const [type,count,amount] of [['deer',3,350],['gold',3,1300]]){
        const nodes=nearby.filter(e=>e.type===type)
        assert.equal(nodes.length,count,map+' seat '+seat)
        for(const e of nodes){
          assert.equal(e.p,-1)
          assert.equal(e.amount,type==='gold'&&Math.hypot(e.x-home.x,e.y-home.y)>8?1200:amount)
          assert.equal(g.blocked[tile(e)],0)
          assert.equal(g.masks[seat][tile(e)],2)
        }
      }
    }
  }
})

test('a camp on a spare vein starts gold mining, supports tools and respects the dev slider',()=>{
  const {g,p,build,issue}=setup(),deposit=g.entities.find(e=>e.type==='gold'&&e.amount===1200)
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
  assert.equal(p.gold+deposit.amount,opening+1200-TYPES.tools.gold)
  assert.equal(p.food,280-TYPES.mine.food-TYPES.tools.food)
  assert.equal('stone' in g.players[1],false)
})

test('hunting precedes harvest, yields finite food, and continues to the next deer',()=>{
  const {g,p,build,workers}=setup(),deer=at(g,'deer')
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
  const nearby=g.entities.filter(e=>e.type==='deer'&&Math.hypot(e.x-home.x,e.y-home.y)<9)
  until(g,()=>g.players[0].gold>150&&nearby.some(e=>e.hunted),3000)
  until(g,()=>g.entities.some(e=>e.type==='farm'&&e.p===0&&e.progress===1&&farmer(g,e)),6400)
})
