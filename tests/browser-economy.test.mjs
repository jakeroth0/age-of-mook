import {test} from 'node:test'
import assert from 'node:assert/strict'
import {TYPES,POWERS,POP_LIMIT,GATHER_RATES,canBuild,createGame,command,cost,place,tick} from '../public/game/sim.js'
import {PATHS,RESEARCH} from '../public/game/paths.js'
import {landmarkChoices,landmarkType} from '../public/game/landmarks.js'
import {ageFor,researchError} from '../public/game/progression.js'
import {davisRank,davisRanks} from '../public/game/davis.js'
import {coachAdvice} from '../public/game/coach.js'
import {timeline,counters,saveReport,readReports} from '../public/game/results-data.js'
import {playerScore} from '../public/game/score.js'
import {createSandbox,sandboxAction} from '../public/game/sandbox.js'
import {food,currency} from '../public/game/currency.js'

const clans={
  mooks:['Bagels','PL'],burd:['Tuna Steaks','AMD'],mooch:['Buttered Spaghetti','AXSM'],
  salmon:['Tortilla Chips','V-Bucks'],husky:['Pizza Slices','GME'],josh:['Man Cakes','Castar'],
  davis:['MREs','Medals']
}
const keys=Object.keys(clans)
const setup=(faction='josh',extra={})=>({seed:42,landmarks:true,objectives:true,
  players:[{name:'Home',faction},{name:'Away',faction:'mooks'}],...extra})
const run=(g,n)=>{for(let i=0;i<n&&g.winner===null;i++)tick(g)}
const crew=g=>g.entities.filter(e=>e.p===0&&e.type==='worker')
const town=g=>g.entities.find(e=>e.p===0&&e.type==='keep')
const build=(g,type,ids=crew(g).map(e=>e.id))=>{
  const base=town(g)
  for(let r=2;r<12;r++)for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){
    const x=base.x+dx,y=base.y+dy
    if(Math.max(Math.abs(dx),Math.abs(dy))!==r||!canBuild(g,0,type,x,y))continue
    const id=g.next
    assert.equal(command(g,0,{kind:'build',type,ids,x,y}),undefined)
    return g.ids[id]
  }
  assert.fail('No open spot for '+type)
}
function finish(g,site){
  for(let i=0;i<750&&site.progress<1;i++)tick(g)
  assert.equal(site.progress,1,site.type)
}
function balanced(p){
  for(const key of ['food','gold'])assert.ok(Number.isSafeInteger(p[key])&&p[key]>=0)
  assert.deepEqual(Object.keys(p.bank).sort(),['food','gold'])
  assert.equal('wood' in p||'stone' in p,false)
}

test('all seven skins use food and gold for the full cost table and all research',()=>{
  assert.deepEqual(Object.keys(POWERS),keys)
  assert.deepEqual(Object.keys(GATHER_RATES),['food','gold'])
  assert.deepEqual(ageFor,{age:2,age3:3})
  assert.equal(POP_LIMIT,200)
  for(const key of ['stone','university','lumber','age4','landmark4a','landmark4b'])assert.ok(!TYPES[key])
  for(const faction of keys){
    assert.deepEqual([food(faction).name,currency(faction).ticker],clans[faction])
    assert.deepEqual(Object.keys(PATHS[faction]),['2','3'])
    for(const [type,spec] of Object.entries(TYPES)){
      const price=cost({faction},type)
      assert.deepEqual(Object.keys(price),['food','gold'])
      assert.equal('wood' in spec||'stone' in spec,false,type)
      if(spec.time)assert.ok(price.food+price.gold>0,type)
      for(const id of spec.trains||[])assert.ok(TYPES[id],id)
    }
    for(const age of [2,3])for(const path of PATHS[faction][age]){
      const item=RESEARCH[path.unlock]
      assert.equal(item.age,age)
      assert.equal(item.faction,faction)
      assert.ok(TYPES[item.building].trains.includes(path.unlock))
      for(const bonus of [item,path])assert.ok(!['wood','stone'].includes(bonus.effect))
    }
  }
  for(const [id,spec] of Object.entries(RESEARCH)){
    assert.ok(TYPES[spec.building].trains.includes(id))
    assert.ok(spec.age<=3)
    assert.ok(!spec.requires||RESEARCH[spec.requires])
  }
})

test('six-player starts, mining, gathering and scores are finite on every map',()=>{
  for(const map of ['valley','river','isles','campus','pond','woods']){
    const players=keys.slice(0,6).map(faction=>({name:faction,faction}))
    const g=createGame(setup('josh',{map,players,format:'3v3'}))
    assert.equal(g.sites.length,3)
    assert.equal(g.entities.filter(e=>e.type==='relic').length,5)
    assert.equal(g.entities.some(e=>e.type==='stone'),false)
    for(const p of g.players){
      balanced(p)
      assert.deepEqual([p.food,p.gold,p.pop],[280,150,6])
      const jobs=g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(w=>w.order.resource)
      assert.deepEqual(jobs.sort(),['food','food','food','gold','gold'])
    }
    run(g,100)
    for(const p of g.players){
      balanced(p)
      assert.ok(p.food>280&&p.gold>150)
      assert.ok(Number.isFinite(playerScore(p,counters(p))))
      assert.ok(!['stone','wood'].includes(coachAdvice(g,p)?.resource))
    }
  }
})

test('villagers must finish both advancements, Age III is final, Davis can still earn both promotions',()=>{
  for(const faction of keys){
    const g=createGame(setup(faction)),p=g.players[0]
    Object.assign(p,{food:10000,gold:10000})
    for(const age of [2,3]){
      const job=age===2?'age':'age3'
      assert.match(command(g,0,{kind:'train',type:job,id:town(g).id}),/villagers/)
      assert.equal(coachAdvice(g,p).id,'advance-'+age)
      const type=landmarkType(age,0),before=[p.food,p.gold],price=cost(p,job)
      assert.deepEqual(cost(p,type),price)
      const site=build(g,type)
      assert.deepEqual([p.food,p.gold],[before[0]-price.food,before[1]-price.gold])
      assert.equal(p.age,age-1)
      finish(g,site)
      assert.equal(p.age,age)
      assert.equal(researchError(g,p,PATHS[faction][age][0].unlock),undefined)
      assert.ok(researchError(g,p,PATHS[faction][age][1].unlock))
      if(faction==='davis'){
        finish(g,build(g,landmarkType(age,1)))
        assert.equal(davisRank(p),age-1)
        assert.equal(p.age,age)
      }
    }
    assert.equal(davisRanks.length,3)
    assert.deepEqual(landmarkChoices(g,p),[])
    assert.ok(command(g,0,{kind:'train',id:town(g).id,type:'age4'}))
    assert.equal(landmarkType(4),null)
    for(const type of ['university','lumber','landmark4a'])assert.equal(canBuild(g,0,type,19,13),false)
    balanced(p)
  }
})

test('tree clearance grants no income, gold buys farms and cancellation refunds only what was paid',()=>{
  const g=createGame(setup('salmon')),p=g.players[0],ids=crew(g).map(w=>w.id)
  const tree=g.entities.find(e=>e.type==='wood')
  assert.equal(command(g,0,{kind:'target',target:tree.id,ids}),undefined)
  run(g,180)
  assert.ok(!g.ids[tree.id])
  assert.deepEqual([p.food,p.gold],[280,150])
  const field=build(g,'farm')
  assert.equal(p.gold,100)
  finish(g,field)
  run(g,100)
  assert.ok(p.food>280)
  const before=[p.food,p.gold]
  const id=town(g).id
  assert.equal(command(g,0,{kind:'train',type:'worker',id}),undefined)
  assert.equal(p.food,before[0]-34)
  assert.equal(command(g,0,{kind:'cancel',id}),undefined)
  assert.deepEqual([p.food,p.gold],before)
  balanced(p)
})

test('sandbox, trainer and post-game reports use the same currencies and age cap',()=>{
  const sandbox=createSandbox(setup())
  const edit=(kind,age)=>sandboxAction(sandbox,{kind,pid:0,age})
  assert.equal(edit('resources').ok,true)
  assert.equal(edit('age',3).ok,true)
  assert.equal(edit('age',4).ok,false)
  balanced(sandbox.players[0])
  const g=createGame(setup()),p=g.players[0]
  run(g,150)
  assert.equal(command(g,1,{kind:'surrender'}),undefined)
  assert.equal(g.winner,0)
  const store=new Map()
  globalThis.localStorage={setItem:(key,val)=>store.set(key,val),getItem:key=>store.get(key)}
  try{
    assert.ok(saveReport(g,p,true,timeline(g)))
    const [report]=readReports()
    assert.equal(report.g.winner,0)
    const row=report.points.at(-1).rows[0]
    assert.equal(row.gathered,row.food+row.gold)
    assert.equal(row.stock,p.food+p.gold)
    assert.equal('wood' in row||'stone' in row,false)
  }finally{delete globalThis.localStorage}
})

test('three stored Bud Lights earn three gold per second and never trigger a site timer',()=>{
  const g=createGame(setup('salmon')),p=g.players[0],tc=town(g)
  command(g,0,{kind:'stop',ids:crew(g).map(w=>w.id)})
  const monk=place(g,'monk',0,tc.x+2,tc.y)
  p.pop++
  for(const relic of g.entities.filter(e=>e.type==='relic').slice(0,3)){
    Object.assign(relic,{x:monk.x,y:monk.y})
    assert.equal(command(g,0,{kind:'target',target:relic.id,ids:[monk.id]}),undefined)
    tick(g)
    assert.equal(monk.carrying,true)
    assert.equal(command(g,0,{kind:'target',target:tc.id,ids:[monk.id]}),undefined)
    run(g,2)
    assert.equal(monk.carrying,false)
  }
  assert.equal(p.relics,3)
  const balance=p.gold
  run(g,1200)
  assert.equal(p.gold-balance,360)
  assert.deepEqual(g.races,[])
  assert.equal(g.winner,null)
  assert.ok(g.sites.every(s=>s.owner===null))
})

test('a full bot mobilizes immediately and never waits for a scheduled attack',()=>{
  const config=setup('mooch')
  config.players[0].bot=true
  const g=createGame(config),p=g.players[0],army=[]
  p.cap=POP_LIMIT
  while(p.pop<p.cap){
    const type=p.pop%3?'spear':'siege'
    const x=3.5+p.pop%14,y=3.5+Math.floor(p.pop/14)
    if(g.blocked[Math.floor(x)+80*Math.floor(y)])army.push(place(g,type,0,6.5,6.5))
    else army.push(place(g,type,0,x,y))
    p.pop++
  }
  p.nextWave=3000
  tick(g)
  assert.equal(p.pop,200)
  assert.ok(army.every(e=>e.order?.kind==='attackMove'))
  balanced(p)
})
