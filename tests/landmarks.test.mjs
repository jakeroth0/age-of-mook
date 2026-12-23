import {test} from 'node:test'
import assert from 'node:assert/strict'
import {TYPES,createGame,command,cost,tick,clean,canBuild,place,statsFor} from '../public/game/sim.js'
import {isLandmark,landmarkChoices,landmarkError,landmarkInfo,landmarkType} from '../public/game/landmarks.js'
import {PATHS} from '../public/game/paths.js'
import {researchError} from '../public/game/progression.js'
import {counters} from '../public/game/results-data.js'
import {createSandbox,sandboxAction,sandboxBuildings} from '../public/game/sandbox.js'

function world(faction='burd',landmarks=true,make=createGame){
  const players=[{name:'Home',faction},{name:'Away',faction:'mooks'}]
  const g=make({seed:42,players,landmarks}),p=g.players[0]
  const ids=g.entities.filter(e=>e.type==='worker'&&e.p===0).map(e=>e.id)
  const keep=g.entities.find(e=>e.type==='keep'&&e.p===0)
  const issue=c=>assert.equal(command(g,0,c),undefined,JSON.stringify(c))
  issue({kind:'stop',ids})
  Object.assign(p,{food:10000,gold:10000})
  const build=(type,builders=ids)=>{
    for(const [x,y] of [[19,13],[10,21],[9,9],[17,22],[23,16],[20,19],[6,13],[18,6],[12,24]]){
      if(!canBuild(g,0,type,x,y))continue
      const id=g.next
      issue({kind:'build',type,x,y,ids:builders})
      return g.ids[id]
    }
    assert.fail('No site for '+type)
  }
  return {g,p,ids,keep,issue,build}
}
const step=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
function complete(g,b){
  for(let i=0;i<950&&b.progress!==1;i++)tick(g)
  assert.equal(b.progress,1,b.type)
}

test('only explicitly versioned worlds accept landmark builds and reject old age jobs',()=>{
  for(const flag of [false,1,'true']){
    const {g,p,ids,keep,issue}=world('davis',flag)
    assert.equal(g.landmarks,undefined)
    assert.equal(p.twins,undefined)
    assert.deepEqual(landmarkChoices(g,p),[])
    assert.ok(command(g,0,{kind:'build',type:'landmark2a',ids,x:19,y:13}))
    issue({kind:'train',type:'age',id:keep.id})
  }
  const {g,p,ids,keep}=world()
  assert.equal(g.landmarks,true)
  assert.deepEqual(landmarkChoices(g,p),['landmark2a','landmark2b'])
  for(const type of ['age','age3'])assert.match(command(g,0,{kind:'train',type,id:keep.id}),/landmark/i)
  for(const type of ['landmark3a','landmark4b','landmark2x'])assert.ok(command(g,0,{kind:'build',type,ids,x:19,y:13}))
  assert.ok(command(g,0,{kind:'build',type:'landmark2b',ids,x:keep.x,y:keep.y}))
  assert.ok(command(g,0,{kind:'build',type:'landmark2a',ids,x:65,y:65}))
  p.gold=0
  assert.match(command(g,0,{kind:'build',type:'landmark2a',ids,x:19,y:13}),/resources/i)
  assert.equal(p.food,10000)
})

test('every clan receives the chosen path, research, correct milestones and no duplicate rewards',()=>{
  for(const faction of Object.keys(PATHS)){
    const {g,p,build}=world(faction)
    for(const [age,branch,job] of [[2,0,'age'],[3,1,'age3']]){
      const type=landmarkType(age,branch),info=landmarkInfo(faction,type)
      assert.equal(info.name,PATHS[faction][age][branch].name)
      assert.equal(TYPES[type].time,TYPES[job].time)
      assert.deepEqual(cost(p,type),cost(p,job))
      const b=build(type)
      assert.equal(p.age,age-1)
      assert.ok(landmarkError(g,p,landmarkType(age,1-branch)))
      complete(g,b)
      assert.equal(p.age,age)
      assert.equal(p.paths[age],branch)
      assert.equal(researchError(g,p,info.unlock),undefined)
      assert.equal(counters(p).ages[age],b.completedTick)
      assert.ok(counters(p).events.some(e=>e.type===type&&e.kind==='built'))
      assert.ok(command(g,0,{kind:'cancel',id:b.id}))
      b.hp=0
      clean(g)
      assert.ok(landmarkError(g,p,type))
      assert.equal(p.dead,false)
      assert.equal(g.winner,null)
    }
    assert.equal(counters(p).events.filter(e=>e.kind==='age').length,2)
    if(['salmon','burd'].includes(faction))assert.ok(p.deeds)
    if(faction!=='davis')assert.deepEqual(landmarkChoices(g,p),[])
  }
})

test('a paid foundation can be paused, resumed, cancelled once and replaced on the same terrain',()=>{
  const {g,p,build,issue,ids}=world()
  const terrain=g.blocked.slice()
  const b=build('landmark2b',[ids[0]])
  assert.equal(p.food,9650)
  assert.equal(p.gold,9800)
  step(g,60)
  assert.ok(b.progress>0&&b.progress<1)
  issue({kind:'stop',ids})
  const progress=b.progress
  step(g,20)
  assert.equal(b.progress,progress)
  issue({kind:'target',target:b.id,ids})
  step(g,20)
  assert.ok(b.progress>progress)
  assert.ok(command(g,1,{kind:'cancel',id:b.id}))
  issue({kind:'cancel',id:b.id})
  assert.ok(command(g,0,{kind:'cancel',id:b.id}))
  assert.equal(p.food,10000)
  assert.equal(p.gold,10000)
  assert.deepEqual(g.blocked,terrain)
  assert.deepEqual(landmarkChoices(g,p),['landmark2a','landmark2b'])
  assert.equal(counters(p).completed,0)
  complete(g,build('landmark2a'))
  assert.equal(p.paths[2],0)
})

test('enemy damage destroys an unattended foundation without granting an age or refund',()=>{
  const {g,p,ids,issue,build}=world()
  const b=build('landmark2a')
  const ram=place(g,'ram',1,b.x+2.5,b.y)
  g.players[1].pop++
  g.masks[1].fill(2)
  const attack=()=>command(g,1,{kind:'target',target:b.id,ids:[ram.id]})
  // A plan is nothing to attack. The ram has to wait for the first stone.
  assert.ok(attack())
  ram.x+=3
  for(let i=0;i<120&&b.plan;i++)step(g,1)
  assert.ok(b.progress>0&&!b.plan)
  issue({kind:'stop',ids})
  g.masks[1].fill(2)
  assert.equal(attack(),undefined)
  step(g,120)
  assert.equal(g.ids[b.id],undefined)
  assert.equal(p.age,1)
  assert.equal(p.food,9650)
  assert.equal(p.gold,9800)
  assert.deepEqual(landmarkChoices(g,p),['landmark2a','landmark2b'])
})

test('Davis can finish a second path out of age order without rewriting the first advance',()=>{
  const {g,p,build,keep}=world('davis')
  complete(g,build('landmark2a'))
  const ageTick=p.ageTick
  complete(g,build('landmark3b'))
  const before=statsFor(keep).damage
  for(const type of ['landmark2b','landmark3a'])complete(g,build(type))
  assert.equal(p.age,3)
  assert.equal(p.ageTick,ageTick)
  assert.equal(counters(p).ages[2],ageTick)
  assert.equal(counters(p).events.filter(e=>e.kind==='age').length,2)
  assert.deepEqual(p.paths,{2:0,3:1})
  assert.deepEqual(p.twins,{2:1,3:0})
  assert.equal(statsFor(keep).damage,before*1.25)
  assert.deepEqual(landmarkChoices(g,p),[])
  for(const i of [0,1,2,3])assert.equal(researchError(g,p,'davisPath'+i),undefined)
  const last=g.entities.find(e=>e.p===0&&e.type==='landmark3a')
  for(const e of g.entities)if(e.p===0&&(e.type==='keep'||isLandmark(e.type))&&e!==last)e.hp=0
  clean(g)
  assert.equal(p.dead,false)
  last.hp=0
  clean(g)
  assert.equal(g.winner,1)
})

test('surviving villagers advance again after losing the Town Center and fight until the final landmark falls',()=>{
  const {g,p,ids,keep,issue,build}=world()
  const first=build('landmark2b')
  complete(g,first)
  for(let i=0;i<12;i++)issue({kind:'train',id:keep.id,type:'worker'})
  keep.hp=0
  clean(g)
  assert.equal(g.ids[keep.id],undefined)
  assert.deepEqual([p.dead,p.reserved,g.winner],[false,0,null])
  assert.ok(ids.every(id=>g.ids[id]?.hp>0))
  const last=build('landmark3a')
  complete(g,last)
  assert.equal(p.age,3)
  first.hp=0
  clean(g)
  assert.equal(g.winner,null)
  assert.equal(counters(p).events.some(e=>e.kind==='out'),false)
  const enemy=place(g,'siege',1,last.x,last.y+4)
  g.players[1].pop++
  step(g,3)
  last.hp=1
  assert.equal(command(g,1,{kind:'target',ids:[enemy.id],target:last.id}),undefined)
  step(g,60)
  assert.deepEqual([p.dead,p.pop,g.winner],[true,0,1])
  assert.deepEqual(counters(p).events.filter(e=>e.kind==='out').map(e=>e.type),['landmark3a'])
})

test('the Town Center alone sustains a clan, an unfinished age landmark does not',()=>{
  const {g,p,keep,build}=world()
  const first=build('landmark2a')
  complete(g,first)
  first.hp=0
  clean(g)
  assert.deepEqual([p.dead,g.winner],[false,null])
  const unfinished=build('landmark3a')
  assert.ok(unfinished.progress<1)
  keep.hp=0
  clean(g)
  assert.deepEqual([p.dead,g.winner],[true,1])
  assert.equal(g.ids[unfinished.id],undefined)
})

test('AI raids, building and simultaneous destruction work after both Town Centers fall',()=>{
  const {g,p,keep,build,ids,issue}=world()
  const base=build('landmark2a')
  complete(g,base)
  issue({kind:'stop',ids})
  const rival=g.entities.find(e=>e.p===1&&e.type==='keep')
  const target=place(g,'landmark2b',1,rival.x-4,rival.y)
  keep.hp=rival.hp=0
  clean(g)
  assert.equal(g.winner,null)
  const unit=place(g,'spear',0,base.x,base.y+3)
  p.pop++
  p.bot=true
  g.tick=9000
  tick(g)
  assert.equal(unit.order.kind,'attackMove')
  assert.deepEqual([unit.order.x,unit.order.y],[target.x,target.y])
  assert.ok(g.entities.some(e=>e.p===0&&e.progress<1&&isLandmark(e.type)))
  base.hp=target.hp=0
  clean(g)
  assert.equal(g.winner,-1)
})

test('sandbox shortcuts never duplicate an age or bypass active landmark construction',()=>{
  const {g,p,build,issue}=world('davis',true,createSandbox)
  assert.equal(sandboxBuildings.some(isLandmark),false)
  const b=build('landmark2a')
  const advance=()=>sandboxAction(g,{kind:'age',pid:0,age:3,branch:1})
  assert.equal(advance().ok,false)
  issue({kind:'cancel',id:b.id})
  assert.equal(advance().ok,true)
  assert.deepEqual(landmarkChoices(g,p),['landmark2a','landmark3a'])
})

test('computer allies pay for and construct landmarks using villagers, including the Davis pair',()=>{
  const {g,p,keep}=world('davis')
  p.bot=true
  for(let i=0;i<3600&&p.twins[2]==null;i++)tick(g)
  assert.equal(p.age,2)
  assert.equal(p.twins[2],1-p.paths[2])
  assert.equal(g.entities.filter(e=>e.p===0&&isLandmark(e.type)&&e.progress===1).length,2)
  assert.equal(keep.queue.some(job=>job.type==='age'),false)
})
