import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as timeout} from 'node:timers'
import {createGame,place,clean} from '../public/game/sim.js'

const dialog={querySelector(){return null},showModal(){}}
globalThis.document={addEventListener(){},querySelector:key=>key==='#dialog'?dialog:{}}
test.mock.method(globalThis,'setTimeout',(...args)=>timeout(...args).unref())
const {victoryTracker}=await import('../public/game/victory-ui.js')

function setup(objectives=true,landmarks=false){
  const players=[1,2,1,2].map((team,id)=>({team,faction:'husky',name:'Player '+id}))
  const g=createGame({players,format:'2v2',objectives,landmarks})
  const flags={},button={dataset:{},classList:{toggle(key,value){flags[key]=value}},setAttribute(key,value){this[key]=value}}
  const update=victoryTracker(g,g.players[0],button,()=>{},()=>{})
  update()
  return {g,button,flags,update}
}

test('Conquest counts opponents only and omits disabled victory conditions',()=>{
  const {g,button,flags,update}=setup(false)
  assert.ok(flags['conquest-only'])
  g.players[1].dead=g.players[2].dead=true
  update()
  assert.match(button.innerHTML,/1 \/ 2 defeated/)
  assert.doesNotMatch(button.innerHTML,/Sacred Sites|Monument/)
  button.onclick()
  assert.match(dialog.innerHTML,/Destroy all rival Town Centers/)
  assert.doesNotMatch(dialog.innerHTML,/Sacred Sites|Monument/)
})

test('landmark conquest shows only friendly survival information, with no hidden enemy totals',()=>{
  const {g,button,update}=setup(false,true)
  assert.match(button.innerHTML,/Landmarks/)
  assert.match(button.dataset.tip,/Your landmarks standing · 1/)
  const original=button.innerHTML
  place(g,'landmark2a',1,49,55)
  const b=place(g,'landmark2a',0,18,13,0,.8)
  update()
  assert.equal(button.innerHTML,original)
  b.progress=1
  update()
  assert.match(button['aria-label'],/Your landmarks standing · 2/)
  g.entities.find(e=>e.p===0&&e.type==='keep').hp=0
  clean(g)
  update()
  assert.match(button.dataset.tip,/Your landmarks standing · 1/)
  button.onclick()
  assert.match(dialog.innerHTML,/completed age landmarks/)
  assert.match(dialog.innerHTML,/Foundations do not count/)
})

test('the overlay uses public site ownership and private construction progress only for the local player',()=>{
  const {g,button,update}=setup()
  assert.equal(button.innerHTML.match(/<small>OR<\/small>/g).length,2)
  assert.match(button.innerHTML,/Age III/)
  const original=button.innerHTML
  Object.defineProperty(g.players[1],'monument',{get(){assert.fail('read hidden rival Monument')}})
  Object.assign(g.sites[0],{claim:1,progress:.8,contested:false})
  update()
  assert.equal(button.innerHTML,original)
  g.sites[0].owner=2
  g.sites[1].owner=1
  g.players[0].monument=99999
  g.ids[99999]={progress:.47,p:0}
  update()
  assert.match(button.innerHTML,/47%/)
  assert.match(button.innerHTML,/1 \/ 3/)
  assert.equal(button.innerHTML.match(/--owner:/g).length,2)
})

test('simultaneous public timers show both victory paths and retain the compact leader',()=>{
  const {g,button,flags,update}=setup()
  g.tick=310
  g.races=[{pid:1,kind:'monument',since:10},{pid:2,kind:'sites',since:110}]
  g.sites.forEach(s=>s.owner=2)
  update()
  assert.ok(flags.urgent)
  assert.match(button.innerHTML,/Team 2<\/em><span>Monument<\/span><b>01:30<\/b><small>\+1/)
  assert.match(button.innerHTML,/Rival 01:30/)
  assert.match(button.innerHTML,/Ours 01:40/)
  g.tick+=10
  update()
  assert.match(button.innerHTML,/Rival 01:29/)
})
