import test from 'node:test'
import assert from 'node:assert/strict'
import {armyRole,armyRoles,musterArmy} from '../public/game/army-groups.js'
import {armyPanel} from '../public/game/army-panel.js'
import {TYPES,POWERS,createGame,place} from '../public/game/sim.js'

const ids=list=>list.map(e=>e.id)

test('every fighting unit has one battlefield role and civilians have none',()=>{
  const expected={
    spear:'spears',guard:'spears',archer:'ranged',crossbow:'ranged',planeswalker:'ranged',
    rider:'cavalry',siege:'siege',ram:'siege',behemoth:'siege',
    worker:null,scout:null,monk:null,trader:null
  }
  // A new unit must be given a role here instead of silently missing a button.
  const units=Object.keys(TYPES).filter(type=>TYPES[type].kind==='unit')
  assert.deepEqual(units.sort(),Object.keys(expected).sort())
  for(const [type,role] of Object.entries(expected)){
    assert.equal(armyRole({type}),role,type)
    const {base}=TYPES[type]
    if(base)assert.equal(armyRole({type:base,variant:type}),role,type+' as placed in a match')
  }
  for(const type of ['keep','barracks','wood','deer'])assert.equal(armyRole({type}),null)
  assert.equal(armyRole(undefined),null)
})

test('clan troops keep their class: mages shoot, terriers and camels ride, Quakehorn is siege',()=>{
  const players=Object.keys(POWERS).slice(0,6).map(faction=>({faction,name:faction}))
  const g=createGame({seed:3,map:'campus',players,format:'ffa'})
  for(const p of g.players){
    const placed=Object.fromEntries(['spear','guard','archer','crossbow','rider','siege','ram']
      .map((type,i)=>[type,place(g,type,p.id,30+i,40+p.id).id]))
    if(p.faction==='husky')placed.planeswalker=place(g,'planeswalker',p.id,38,40+p.id).id
    if(p.faction==='josh')placed.behemoth=place(g,'behemoth',p.id,38,40+p.id).id
    const roll=musterArmy(g.entities,p.id),pick=(...types)=>types.map(t=>placed[t]).filter(Boolean)
    assert.deepEqual(ids(roll.spears),pick('spear','guard'))
    assert.deepEqual(ids(roll.ranged),pick('archer','crossbow','planeswalker'))
    assert.deepEqual(ids(roll.cavalry),pick('rider'))
    assert.deepEqual(ids(roll.siege),pick('siege','ram','behemoth'))
    assert.deepEqual(ids(roll.all).sort((a,b)=>a-b),Object.values(placed).sort((a,b)=>a-b))
  }
})

function field(){
  let n=1
  const unit=(type,p=0,extra={})=>({id:n++,type,p,hp:50,...extra})
  const g={tick:1,entities:[unit('worker'),unit('scout'),unit('spear'),unit('spear',0,{variant:'guard'}),
    unit('archer'),unit('rider'),unit('spear',1),unit('spear',0,{hp:0})]}
  const calls=[],notices=[],writes=[]
  let selected=[]
  const node=id=>{
    const count={set textContent(v){writes.push([id,v])}},attributes={},classes=new Set()
    return {dataset:{army:id},attributes,classes,querySelector:()=>count,
      classList:{toggle:(name,on)=>on?classes.add(name):classes.delete(name)},
      getAttribute:k=>attributes[k]??null,setAttribute:(k,v)=>{attributes[k]=v;writes.push([id,k,v])}}
  }
  const buttons=Object.fromEntries(['all',...armyRoles.map(r=>r.id)].map(id=>[id,node(id)]))
  const panel=armyPanel({g,pid:0,board:{querySelectorAll:()=>Object.values(buttons)},
    at:()=>selected,select:(list,multi=false,go=false)=>{selected=list;calls.push([ids(list),go])},
    notice:text=>notices.push(text),binding:id=>id==='armySiege'?'Unbound':'Ctrl+Shift+'+id,esc:s=>s,miniature:t=>'<'+t+'>',I:t=>'<'+t+'>'})
  return {g,unit,panel,calls,notices,writes,buttons,choose:list=>{selected=list}}
}

test('the first press selects without moving the camera and a repeat centers on the same troops',()=>{
  const {g,panel,calls,notices,choose,unit}=field()
  panel.pick('all')
  panel.pick('all')
  assert.deepEqual(calls,[[[3,4,5,6],false],[[3,4,5,6],true]])
  // One tapped soldier widens to its whole class.
  choose([g.entities[2]])
  panel.pick('spears')
  assert.deepEqual(calls.at(-1),[[3,4],false])
  // A reinforcement makes the button select again before it centers.
  g.entities.push(unit('spear'))
  panel.pick('spears')
  assert.deepEqual(calls.at(-1),[[3,4,9],false])
  const before=calls.length
  panel.pick('siege')
  panel.pick('nonsense')
  assert.equal(calls.length,before)
  assert.match(notices[0],/workshop/i)
  assert.equal(notices.length,1)
})

test('Shift adds a class once and never drags an enemy into the selection',()=>{
  const {g,panel,calls,choose}=field()
  choose([g.entities[4],g.entities[6]])
  panel.pick('ranged',true)
  panel.pick('cavalry',true)
  assert.deepEqual(calls.map(([list])=>list),[[5],[5,6]])
})

test('counts are read once per tick and the page changes only when a number or selection does',()=>{
  const {g,panel,writes,buttons,choose}=field()
  let reads=0
  const entities=g.entities
  g.entities=new Proxy(entities,{get(list,key){if(key===Symbol.iterator)reads++;return Reflect.get(list,key)}})
  panel.update()
  assert.equal(reads,1)
  assert.deepEqual(Object.values(buttons).map(b=>b.dataset.count),['4','1','2','1','0'])
  assert.ok(buttons.siege.classes.has('empty')&&!buttons.all.classes.has('empty'))
  assert.match(buttons.spears.attributes['aria-label'],/spearmen · 2$/)
  writes.length=0
  for(let i=0;i<20;i++)panel.update()
  assert.deepEqual(writes,[])
  assert.equal(reads,1)
  g.tick++
  panel.update()
  assert.equal(reads,2)
  assert.deepEqual(writes,[])
  choose([entities[4]])
  panel.update()
  assert.deepEqual(writes,[['ranged','aria-pressed','true']])
  entities[4].hp=0
  g.tick++
  choose([])
  panel.update()
  assert.equal(buttons.ranged.dataset.count,'0')
  assert.equal(buttons.ranged.attributes['aria-pressed'],'false')
})

test('phone cards and the desktop strip offer the same five choices with current keys',()=>{
  const {panel}=field()
  const found=html=>[...html.matchAll(/data-army="(\w+)"/g)].map(m=>m[1])
  const every=['all','ranged','spears','cavalry','siege']
  assert.deepEqual(found(panel.cards()),every)
  assert.deepEqual(found(panel.strip()),every)
  assert.match(panel.strip(),/all military units \(Ctrl\+Shift\+army\)/)
  assert.match(panel.strip(),/all siege units · Click again/)
})
