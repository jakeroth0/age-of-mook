import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,tick} from '../public/game/sim.js'

const dialog={open:false}
globalThis.mookBrowser=true
globalThis.document={addEventListener(){},querySelector:s=>s==='#dialog'?dialog:{}}
const {battleKeys,buildBinding}=await import('../public/game/controls.js')
const {binding}=await import('../public/game/keymap.js')
const {setControl}=await import('../public/game/preferences.js')
function input(){
  const entities=['worker','worker','scout','trader','keep','barracks'].map((type,id)=>({id,p:0,type,hp:10,progress:1}))
  const g={players:[{age:1,faction:'mooks'}],ids:entities,objectives:true,landmarks:true}
  let selected=[],grid=''
  const out=[]
  const select=list=>{selected=list;grid=''}
  const choose=(...ids)=>select(ids.map(i=>entities[i]))
  const handle=battleKeys({g,pid:0,keys:new Set(),at:()=>selected,select,mine:()=>entities,
    mode:()=>'',grid:()=>grid,setGrid:v=>{grid=v},clearMode:()=>{grid=''},
    cycle:items=>select([items[(items.indexOf(selected[0])+1)%items.length]]),
    unit:e=>e.id<4,building:e=>e.id>=4,canRelease:()=>true,canRally:()=>true,
    product:(type,batch)=>out.push([type,batch]),useOrder:name=>out.push(name),
    idle:()=>entities.slice(0,2),rotate:angle=>out.push(angle),queueMode:()=>out.push('queue'),
    toggleTimer:()=>out.push('timer'),teamColors:()=>out.push('colors'),menu:()=>out.push('menu')})
  const press=(key,extra={})=>handle({code:key.length===1?(/\d/.test(key)?'Digit':'Key')+key:key,
    shiftKey:false,altKey:false,ctrlKey:false,preventDefault(){this.defaultPrevented=true},...extra})
  return {press,choose,out,g,selection:()=>selected.map(e=>e.id)}
}

test('desktop grid uses the same shortcut for each tile and command',()=>{
  const {press,choose,out,g}=input()
  choose(0)
  for(const [keys,building] of Object.entries({QQ:'house',QA:'farm',QS:'barracks',QF:'school',WA:'range',WS:'stable',EQ:'monastery',EZ:'castle',RZ:'monument'})){
    assert.equal(buildBinding(building,''),keys.split('').join(' '))
    for(const key of keys)press(key)
    assert.deepEqual(out.pop(),[building,false])
  }
  g.objectives=false;press('R');press('Z')
  assert.deepEqual(out,[])
  press('T');press('F');press('G')
  choose(4);press('G');press('D');press('Q',{shiftKey:true})
  choose(2);press('A');press('D');press('S');press('V')
  assert.deepEqual(out,['landmark','garrison','shelter','rally','unload',['worker',true],'attackMove','patrol','stop','hold'])
})

test('Shift with a number appends to a saved group and preserves current selection',()=>{
  const {press,choose,selection}=input()
  choose(0);press('1',{ctrlKey:true})
  choose(1);press('1',{shiftKey:true})
  assert.deepEqual(selection(),[1])
  press('1');assert.deepEqual(selection(),[0,1])
  choose(1);press('1',{ctrlKey:true,altKey:true});press('1')
  assert.deepEqual(selection(),[0])
  setControl('exclusive',true,false)
  try{
    choose(1,2);press('2',{ctrlKey:true})
    choose(2);press('3',{ctrlKey:true});press('2')
    assert.deepEqual(selection(),[1])
  }finally{setControl('exclusive',false,false)}
})

test('camera, global displays and economy keys do not run while typing or in a modal',()=>{
  const {press,choose,selection,out}=input()
  assert.equal(binding('wood'),'Ctrl+W')
  assert.equal(binding('stone'),'Ctrl+S')
  choose(1);press('Period');assert.deepEqual(selection(),[3])
  press('Period',{ctrlKey:true});assert.deepEqual(selection(),[0,1])
  press('BracketLeft');press('BracketRight');press('F11');press('Insert')
  press('Q',{ctrlKey:true,shiftKey:true});press('F10')
  press('F10',{target:{matches:()=>true}})
  dialog.open=true
  try{press('BracketLeft');press('Insert')}finally{dialog.open=false}
  assert.deepEqual(out,[-Math.PI/4,Math.PI/4,'timer','colors','queue','menu'])
})

test('right-drag faces a line of units perpendicular to its march, even in a queued move',()=>{
  const g=createGame({map:'campus',seed:2891,players:[{name:'One',bot:false,faction:'salmon'},{name:'Two',bot:false,faction:'husky'}]})
  const pair=g.entities.filter(e=>e.p===0&&e.type==='worker').slice(0,2)
  const ids=pair.map(e=>e.id)
  const move={kind:'move',x:pair[0].x,y:pair[0].y,ids}
  assert.equal(command(g,0,{...move,heading:180}),undefined)
  assert.equal(pair[0].order.x,pair[1].order.x)
  assert.notEqual(pair[0].order.y,pair[1].order.y)
  assert.equal(command(g,0,{...move,heading:0,append:true}),undefined)
  assert.ok(pair.every(e=>e.order.faceLeft===true&&e.pending[0].faceLeft===false))
  for(let i=0;i<140;i++)tick(g)
  assert.ok(pair.every(e=>!e.order&&!e.flip))
})

test('tree clearing and the alternate wood shortcut find the same worker',()=>{
  const {press,g,selection}=input()
  g.ids[1].order={kind:'clear',target:72}
  press('W',{ctrlKey:true});assert.deepEqual(selection(),[1])
  press('B',{ctrlKey:true});assert.deepEqual(selection(),[1])
})

test('adding a grid position does not erase existing custom keys or assign a duplicate',async()=>{
  globalThis.localStorage={getItem:name=>name==='aom.bindings.classic.v1'?JSON.stringify({gridQ:'F',scout:'Ctrl+W',trader:'D'}):null}
  try{
    const map=await import('../public/game/keymap.js?older-grid-profile')
    assert.equal(map.gridKey('Q'),'F')
    assert.notEqual(map.gridKey('F'),'F')
    assert.equal(map.binding('scout'),'Ctrl+W')
    assert.equal(map.binding('wood'),'Unbound')
    assert.equal(map.binding('trader'),'D')
    assert.equal(map.binding('patrol'),'Unbound')
  }finally{delete globalThis.localStorage}
})
