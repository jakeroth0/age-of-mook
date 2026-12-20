import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame, command, tick, TYPES} from '../public/game/sim.js'
import {botSpell, spellTargets} from '../public/game/spells.js'

function arena(){
  const players=['husky','burd','josh','husky'].map((faction,i)=>({name:'p'+i,faction}))
  const g=createGame({seed:9,format:'2v2',players})
  g.masks[0].fill(2)
  return g
}
const units=(g,p)=>g.entities.filter(e=>e.p===p&&TYPES[e.type].kind==='unit')
const put=(e,x=40,y=40)=>Object.assign(e,{x,y})
const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const spell=(slot,card,x=40,y=40)=>({kind:'spell',slot,card,x,y})
const cycle=(slot,card)=>({kind:'cycle',slot,card})
const issue=(g,c)=>assert.equal(command(g,0,c),undefined)

test('Husky seats own independent hands, validate stale commands and replay the native shuffle',()=>{
  const g=arena(),p=g.players[0],other=g.players[3]
  const fresh=structuredClone(p.book),rng=g.rng
  for(const c of [cycle(-1,0),cycle('1',1),cycle(0,2),cycle(3,3),spell(0,1),spell(0,0,NaN),spell(0,0,-1)])assert.ok(command(g,0,c))
  assert.ok(command(g,1,cycle(0,0)))
  assert.ok(command(g,1,spell(0,0)))
  assert.deepEqual(p.book,fresh)
  for(const [i,expected] of [3,4,5,2,0,1,3,5,4].entries()){
    if(i)p.book=JSON.parse(JSON.stringify(p.book))
    const slot=i%3,old=p.book.hand[slot]
    issue(g,cycle(slot,old))
    assert.equal(p.book.hand[slot],expected)
    assert.equal(p.book.cycle,200)
    assert.equal(p.book.mana,5)
    assert.ok(command(g,0,cycle(slot,expected)))
    assert.deepEqual([...p.book.hand,...p.book.draw,...p.book.discard].sort(),[0,1,2,3,4,5])
    p.book.cycle=0
    assert.ok(command(g,0,cycle(slot,old)))
  }
  assert.deepEqual(other.book,fresh)
  assert.equal(g.rng,rng)
})

test('Ember Disc hits the five nearest visible enemies, resolves ties by id and cleans up kills',()=>{
  const g=arena(),p=g.players[0],enemies=units(g,1)
  const ally=put(units(g,2)[0])
  enemies.forEach((e,i)=>put(e,i===0?43:41))
  enemies[1].hp=10
  const old=g.players[1].pop
  issue(g,spell(0,0))
  assert.equal(ally.hp,ally.maxHp)
  assert.equal(enemies[0].hp,enemies[0].maxHp)
  assert.equal(p.kills,1)
  assert.equal(g.players[1].pop,old-1)
  assert.equal(g.ids[enemies[1].id],undefined)
  for(const e of enemies.slice(2))assert.equal(e.hp,e.maxHp-24)
  assert.deepEqual(p.book.hand,[3,1,2])
  assert.equal(p.book.mana,1)
  assert.equal(p.book.lock,40)
  assert.ok(g.fx.some(e=>e.type==='spell'&&e.card===0&&e.radius===3.5&&e.duration===14))
})

test('Fog at the aim point or on a target blocks attacks without spending or revealing hidden units',()=>{
  const g=arena(),p=g.players[0],enemy=put(units(g,1)[0],41)
  const before=structuredClone(p.book)
  g.masks[0][40*80+41]=1
  assert.ok(command(g,0,spell(0,0)))
  assert.ok(command(g,0,spell(2,2)))
  assert.ok(command(g,0,{kind:'power',x:41,y:40}))
  assert.deepEqual(p.book,before)
  assert.equal(g.fx.length,0)
  issue(g,{kind:'power',x:40,y:40})
  assert.equal(enemy.stun,0)
  assert.equal(p.deeds,0)
})

test('Mana and shared lock run on simulation ticks, independently of Cycle and Flash cooldown',()=>{
  const g=arena(),p=g.players[0],b=p.book
  const scout=units(g,0).find(e=>e.type==='scout')
  const {x,y}=scout
  const power={kind:'power',x,y}
  advance(g,98)
  assert.equal(b.regen,0)
  issue(g,cycle(0,0))
  issue(g,spell(0,3,x,y))
  assert.equal(b.mana,3)
  advance(g,39)
  assert.equal(b.lock,1)
  assert.ok(command(g,0,power))
  advance(g,1)
  assert.equal(b.lock,0)
  assert.ok(command(g,0,power))
  advance(g,59)
  assert.equal(b.mana,3)
  advance(g,1)
  assert.equal(b.mana,4)
  advance(g,100)
  assert.equal(b.cycle,0)
  assert.equal(b.mana,5)
  issue(g,power)
  assert.equal(p.cooldown,500)
  assert.equal(b.lock,40)
  assert.equal(b.mana,0)
  issue(g,cycle(1,1))
  p.age=4
  advance(g,500)
  assert.equal(p.cooldown,0)
  assert.equal(b.mana,5)
  advance(g,400)
  assert.equal(b.mana,8)
  assert.equal(b.regen,0)
})

test('Campfire only heals wounded teammates and Ice Snare caps four enemies without shortening a stun',()=>{
  const g=arena(),allies=units(g,2),enemies=units(g,1)
  allies.forEach((e,i)=>{put(e);e.hp-=i===1?3:30})
  enemies.forEach(e=>{put(e);e.hp-=10})
  enemies[0].stun=50
  g.players[0].book.mana=6
  issue(g,spell(1,1))
  assert.equal(allies[0].hp,allies[0].maxHp-6)
  assert.equal(allies[1].hp,allies[1].maxHp)
  assert.equal(allies[5].hp,allies[5].maxHp-30)
  assert.equal(enemies[0].hp,enemies[0].maxHp-10)
  assert.ok(command(g,0,spell(2,2)))
  g.players[0].book.lock=0
  issue(g,spell(2,2))
  assert.deepEqual(enemies.map(e=>e.stun),[50,20,20,20,0,0])
  assert.equal(allies[0].stun,0)
})

test('Fault Line excludes keeps and ordinary troops and can punish an exposed Quakehorn',()=>{
  const g=arena(),ally=put(units(g,2)[0]),foe=put(units(g,1)[0])
  const keep=put(g.entities.find(e=>e.p===1&&e.type==='keep'))
  for(let i=0;i<2;i++){issue(g,cycle(i,i));g.players[0].book.cycle=0}
  assert.ok(command(g,0,spell(1,4)))
  const beast=Object.assign(put(units(g,1)[1],41),{type:'siege',variant:'behemoth',hp:500,maxHp:500})
  issue(g,spell(1,4))
  assert.equal(beast.hp,405)
  for(const e of [keep,ally,foe])assert.equal(e.hp,e.maxHp)
})

test('Stonebark absorbs damage once, expires and protects only four allies',()=>{
  const g=arena(),allies=units(g,2)
  allies.forEach(e=>put(e))
  for(let i=0;i<3;i++){issue(g,cycle(i,i));g.players[0].book.cycle=0}
  issue(g,spell(2,5))
  assert.equal(allies[3].shield,18)
  assert.equal(allies[4].shield,undefined)
  g.masks[3].fill(2)
  assert.equal(command(g,3,spell(0,0)),undefined)
  assert.equal(allies[0].shield,0)
  assert.equal(allies[0].hp,allies[0].maxHp-6)
  const h=arena(),u=put(units(h,0)[0])
  for(let i=0;i<3;i++){issue(h,cycle(i,i));h.players[0].book.cycle=0}
  issue(h,spell(2,5))
  advance(h,70)
  assert.equal(u.shield,18)
  tick(h)
  assert.equal(u.shield,0)
})

test('Bot spends the same mana and can only choose visible skirmishes',()=>{
  const g=arena(),p=g.players[0],troops=[put(units(g,0)[0])],foes=units(g,1).slice(0,2)
  foes.forEach(e=>put(e,41))
  assert.deepEqual(spellTargets(g,p,0,40,40),foes)
  const c=botSpell(g,p,troops,foes)
  assert.equal(c.card,0)
  issue(g,c)
  assert.equal(p.book.mana,1)
  assert.equal(botSpell(g,p,troops,foes),undefined)
})

test('Trail Rush moves allies 35% farther, never stacking with Coconut Charge',()=>{
  const stride=(rush,charge)=>{
    const g=arena(),scout=put(units(g,2).find(e=>e.type==='scout'),40.5,40.5)
    g.blocked.fill(0)
    if(rush){
      issue(g,cycle(0,0))
      issue(g,spell(0,3,40.5,40.5))
    }
    if(charge)assert.equal(command(g,2,{kind:'power',x:40.5,y:40.5}),undefined)
    assert.equal(command(g,2,{kind:'move',ids:[scout.id],x:43.5,y:40.5}),undefined)
    tick(g)
    return scout.x-40.5
  }
  const base=stride(false,false),boost=stride(true,false)
  assert.ok(base>0)
  assert.ok(Math.abs(boost/base-1.35)<.001)
  assert.equal(stride(true,true),boost)
})

test('the Rust and LAN catalogs agree on card positions, costs and effects',async()=>{
  const {execFileSync}=await import('node:child_process')
  const {fileURLToPath}=await import('node:url')
  execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/cards.mjs',import.meta.url)),'--check'])
})

test('Camera Flash gives troops a shorter blind than static defenses',()=>{
  const g=arena(),troop=put(units(g,1)[0])
  const base=put(g.entities.find(e=>e.p===1&&e.type==='keep'))
  issue(g,{kind:'power',x:40,y:40})
  assert.deepEqual([troop.stun,base.stun],[20,60])
  assert.equal(g.players[0].book.mana,0)
  assert.ok(command(g,0,spell(2,2)))
})
