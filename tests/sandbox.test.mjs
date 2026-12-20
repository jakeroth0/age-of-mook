import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSandbox, sandboxAction, sandboxUnits, sandboxBuildings, isSandbox } from '../public/game/sandbox.js'
import { createGame, command, POP_LIMIT, tick, TYPES, statsFor } from '../public/game/sim.js'

const config={objectives:true,players:[{name:'You',faction:'husky'},{name:'Rival',faction:'burd',bot:true}]}
const action=(g,kind,args={})=>{
  const result=sandboxAction(g,{kind,pid:0,...args})
  assert.equal(result.ok,true,result.message)
  return result.ids
}
const spawn=(g,type,args={})=>action(g,'spawn',{type,x:40,y:40,...args})
const run=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const tc=g=>g.entities.find(e=>e.type==='keep'&&e.p===0)

test('normal matches, config flags, copied states and ordinary commands cannot open the sandbox',()=>{
  const g=createGame({...config,sandbox:{reveal:true}})
  const order={kind:'spawn',pid:0,type:'archer',count:5,x:40,y:40}
  const next=g.next
  assert.equal(isSandbox(g),false)
  assert.equal(g.sandbox,undefined)
  assert.equal(sandboxAction(g,order).ok,false)
  assert.ok(command(g,0,order))
  assert.equal(g.next,next)
  const sandbox=createSandbox(config)
  assert.equal(isSandbox(sandbox),true)
  assert.equal(isSandbox({...sandbox}),false)
  assert.equal(sandboxAction({...sandbox},order).ok,false)
  assert.equal(sandbox.objectives,false)
  assert.equal(sandbox.players[0].cap,POP_LIMIT)
})

test('reveal and AI toggles affect only the appropriate side and restore exploration',()=>{
  const g=createSandbox(config,{reveal:false,ai:true})
  const initial=g.masks.map(m=>m.slice())
  assert.deepEqual(g.players.map(p=>p.bot),[false,true])
  action(g,'ai',{enabled:false})
  assert.deepEqual(g.players.map(p=>p.bot),[false,false])
  action(g,'reveal',{enabled:true})
  run(g,3)
  assert.ok(g.masks[0].every(v=>v===2))
  assert.ok(g.masks[1].includes(0))
  action(g,'reveal',{enabled:false})
  assert.deepEqual(g.masks,initial)
  action(g,'ai',{enabled:true})
  assert.deepEqual(g.players.map(p=>p.bot),[false,true])
})

test('every selectable unit and building uses its real stats and clears without losing starter units or terrain',()=>{
  const g=createSandbox(config),initial=g.entities.slice(),blocked=g.blocked.slice()
  for(const type of [...sandboxUnits,...sandboxBuildings]){
    const unit=TYPES[type].kind==='unit',count=unit?8:1
    const ids=spawn(g,type,{pid:1,count})
    assert.equal(ids.length,count)
    assert.equal(g.players[1].pop,unit?6+count:6)
    for(const id of ids){
      const e=g.ids[id]
      assert.equal(e.p,1)
      assert.equal(e.variant||e.type,type)
      assert.equal(e.hp,statsFor(e).hp)
      if(!unit)assert.equal(e.progress,1)
      for(const other of g.entities){
        if(other===e)continue
        const margin=TYPES[type].radius+TYPES[other.variant||other.type].radius
        assert.ok(Math.abs(other.x-e.x)>=margin||Math.abs(other.y-e.y)>=margin)
      }
    }
    action(g,'clear')
    assert.deepEqual(g.blocked,blocked)
    assert.deepEqual(g.entities,initial)
    assert.equal(g.players[1].pop,6)
  }
  assert.equal(g.players[1].food,280)
})

test('placement rejects invalid input, impassable terrain and overpopulation atomically',()=>{
  const g=createSandbox(config),next=g.next
  const refused=args=>assert.equal(sandboxAction(g,{kind:'spawn',pid:0,type:'archer',x:40,y:40,...args}).ok,false)
  for(const type of ['keep','monument','age','gold','__proto__'])refused({type})
  for(const count of [-1,0,51,3.5])refused({count})
  for(const x of [-1,80,NaN,Infinity])refused({x})
  refused({pid:2})
  g.players[0].reserved=POP_LIMIT-g.players[0].pop-1
  refused({count:2})
  g.players[0].reserved=0
  g.blocked.fill(1)
  g.blocked[40+40*80]=0
  refused({count:2})
  refused({type:'castle'})
  assert.equal(g.players[0].pop,6)
  assert.equal(g.next,next)
})

test('clear removes sheltered spawned workers and releases training slots while retaining the Town Center',()=>{
  const g=createSandbox(config),keep=tc(g)
  const ids=spawn(g,'worker',{x:keep.x,y:keep.y})
  assert.equal(command(g,0,{kind:'target',target:keep.id,ids}),undefined)
  run(g,15)
  assert.deepEqual(keep.garrison,ids)
  const [id]=spawn(g,'barracks')
  assert.equal(command(g,0,{kind:'train',id,type:'spear'}),undefined)
  assert.equal(g.players[0].reserved,1)
  action(g,'clear')
  assert.deepEqual(keep.garrison,[])
  assert.deepEqual(g.sheltered,{})
  assert.equal(g.players[0].pop,6)
  assert.equal(g.players[0].reserved,0)
  assert.equal(tc(g),keep)
})

test('age shortcuts grant real path bonuses and unlock research without applying any upgrade twice',()=>{
  const g=createSandbox(config),p=g.players[0],foe=g.players[1]
  action(g,'resources')
  assert.deepEqual([p.food,p.wood,p.gold,p.stone],[10280,undefined,10150,undefined])
  assert.equal(foe.food,280)
  assert.equal(command(g,0,{kind:'train',id:tc(g).id,type:'age'}),undefined)
  assert.equal(sandboxAction(g,{kind:'age',pid:0,age:3}).ok,false)
  assert.equal(command(g,0,{kind:'cancel',id:tc(g).id}),undefined)
  assert.equal(sandboxAction(g,{kind:'age',pid:0,age:4}).ok,false)
  action(g,'age',{age:3})
  assert.deepEqual(p.paths,{2:0,3:0})
  assert.equal(tc(g).age,3)
  assert.equal(tc(g).bonuses,p.bonuses)
  const [id]=spawn(g,'barracks')
  assert.ok(command(g,0,{kind:'train',id,type:'huskyPath3'}))
  assert.equal(command(g,0,{kind:'train',id,type:'huskyPath2'}),undefined)
  run(g,225)
  assert.equal(p.research.huskyPath2,true)
  assert.equal(sandboxAction(g,{kind:'age',pid:0,age:3}).ok,false)
  assert.equal(foe.age,1)
})

test('heal restores HP, attack readiness, power and spell cooldowns for the selected side only',()=>{
  const g=createSandbox(config),p=g.players[0]
  const [id]=spawn(g,'rider'),[enemy]=spawn(g,'guard',{pid:1})
  Object.assign(g.ids[id],{hp:1,delay:5,stun:15,hit:g.tick})
  g.ids[enemy].hp=1
  p.cooldown=50
  Object.assign(p.book,{mana:0,lock:20,cycle:100})
  action(g,'heal')
  const unit=g.ids[id]
  assert.equal(unit.hp,unit.maxHp)
  assert.equal(unit.delay+unit.stun+p.cooldown+p.book.lock+p.book.cycle,0)
  assert.equal(p.book.mana,4+p.age)
  assert.equal(g.ids[enemy].hp,1)
})
