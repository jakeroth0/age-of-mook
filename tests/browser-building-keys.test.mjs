import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers'

globalThis.mookBrowser=true
const storage=new Map([['aom.bindings.classic.v1',JSON.stringify({
  allSite_barracks:'U',cycleSite_barracks:'I',allSite_landmark:'Shift+L',scout:'O',
  gridA:'N',shelter:'F'
})]])
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)
}})
const dom={'#dialog':{open:false},'#app':{},'#notices':{}}
globalThis.document={querySelector:s=>dom[s]||null,addEventListener(){}}
test.mock.method(globalThis,'setTimeout',(...args)=>delay(...args).unref())
const {battleKeys}=await import('../public/game/controls.js')
const {binding,proposeBinding}=await import('../public/game/keymap.js')

function fixture(options={}){
  const types=['keep','range','barracks','barracks','stable','barracks','barracks',
    'mill','market','blacksmith','tower','landmark2a','monument','landmark3b','barracks']
  const ids=Object.fromEntries(types.map((type,id)=>[id,{
    id,type,progress:id===5?.75:1,p:id===6?1:0,hp:id===14?0:500
  }]))
  const mine=()=>Object.values(ids).filter(b=>b.p===0)
  let selected=[],hud
  const at=()=>selected.map(id=>ids[id]).filter(Boolean)
  const focus=[],orders=[],actions=[]
  const select=(list,multi,center)=>{
    selected=list.map(b=>b.id)
    if(center)focus.push(selected)
  }
  const handle=battleKeys({
    g:{ids,players:[{faction:'mooks',age:3}]},pid:0,mine,at,select,building:e=>e.type!=='worker',
    mode:()=>'',grid:()=>'',focus:list=>focus.push(list.map(b=>b.id)),
    findKeep:()=>select([ids[0]],false,true),
    cycle:list=>{if(list.length)select([list[(list.indexOf(at()[0])+1)%list.length]],false,true)},
    product:(type,batch)=>orders.push({type,batch,selected}),
    useOrder:action=>actions.push(action),canRally:()=>at().some(e=>['keep','barracks','range','stable'].includes(e.type)),
    onBuildingKeys:api=>{hud=api},...options
  })
  function press(chord,extra){
    const parts=chord.split('+'),key=parts.pop()
    const e={code:key.length===1?'Key'+key:key,key,shiftKey:parts.includes('Shift'),
      ctrlKey:parts.includes('Ctrl'),preventDefault(){this.defaultPrevented=true},...extra}
    handle(e)
    return !!e.defaultPrevented
  }
  return {ids,hud,focus,orders,actions,press,choose:(...list)=>select(list.map(id=>ids[id])),selection:()=>selected}
}

test('the category buttons and F keys choose the same sites and leave production available',()=>{
  const f=fixture()
  for(const [key,id,expected] of [
    ['F1','military',[2,3,1,4]],['F2','economy',[0,8,7]],
    ['F3','tech',[9]],['F4','landmarks',[0,11,13,12]]
  ]){
    assert.ok(f.press(key))
    assert.deepEqual(f.selection(),expected)
    f.hud.selectType('tower')
    f.hud.selectCategory(id)
    assert.deepEqual(f.selection(),expected)
  }
  assert.deepEqual(f.focus,[])
  f.press('F1')
  f.press('F1')
  assert.deepEqual(f.focus,[[2,3,1,4]])
  f.press('Shift+W')
  assert.deepEqual(f.orders,[{type:'archer',batch:true,selected:[2,3,1,4]}])
})

test('Shift-click adds sites once and mixed Tab selects a type before returning to all',()=>{
  const f=fixture()
  f.hud.selectType('tower')
  f.hud.selectCategory('military',true)
  f.hud.selectType('barracks',true)
  assert.deepEqual(f.selection(),[10,2,3,1,4])
  f.hud.tab()
  assert.deepEqual(f.selection(),[10])
  f.press('Tab')
  assert.deepEqual(f.selection(),[2,3])
  f.press('Ctrl+Tab')
  assert.deepEqual(f.selection(),[10])
  delete f.ids[1]
  f.hud.tab(true)
  assert.deepEqual(f.selection(),[10,2,3,4])
  f.press('Shift+Tab')
  assert.deepEqual(f.selection(),[4])
  f.press('Shift+Tab')
  assert.deepEqual(f.selection(),[2,3])
})

test('one building type cycles by site and restores the selected group',()=>{
  const f=fixture()
  f.hud.selectType('barracks')
  for(const expected of [[2],[3],[2,3]]){
    f.press('Tab')
    assert.deepEqual(f.selection(),expected)
  }
  f.hud.tab(true)
  assert.deepEqual(f.selection(),[3])
  f.hud.cycleType('barracks',true)
  assert.deepEqual(f.selection(),[2])
  f.press('I')
  assert.deepEqual(f.selection(),[3])
  assert.deepEqual(f.focus,[[2],[3]])
})

test('saved per-type bindings respect chat, reserved chords, remaps and completed landmarks',()=>{
  const f=fixture()
  assert.equal(binding('scout'),'O')
  assert.equal(binding('cycleSite_range'),'Unbound')
  assert.ok(proposeBinding('allSite_stable','Ctrl+F1').error)
  assert.ok(proposeBinding('allSite_range','Q').error)
  assert.equal(f.press('U',{target:{matches:()=>true}}),false)
  assert.deepEqual(f.selection(),[])
  assert.ok(f.press('U'))
  assert.deepEqual(f.selection(),[2,3])
  assert.ok(f.press('Shift+L'))
  assert.deepEqual(f.selection(),[11,13])
  f.ids[13].progress=.8
  f.press('Shift+L')
  assert.deepEqual(f.selection(),[11])
})

test('H cycles finished Town Centers and Ctrl+H returns to the capital',()=>{
  const f=fixture()
  f.ids[15]={...f.ids[0],id:15}
  f.press('H')
  f.press('H')
  f.press('Ctrl+H')
  assert.deepEqual(f.focus,[[0],[15],[0]])
})

test('the remapped rally key works on owned production foundations before training opens',()=>{
  const f=fixture()
  f.press('H')
  assert.equal(f.press('F'),true)
  f.press('F1')
  f.press('F')
  f.hud.selectType('tower')
  f.press('F')
  f.choose(5)
  f.press('Q')
  assert.deepEqual(f.orders,[])
  assert.ok(f.press('F'))
  f.choose(6)
  f.press('F')
  f.ids[16]={id:16,p:0,type:'worker'}
  f.choose(0,16)
  f.press('F')
  f.choose(16,0)
  f.press('F')
  storage.set('aom.macros.classic.v1',JSON.stringify(['H F','','','','','','','','']))
  f.press('Alt+1')
  storage.delete('aom.macros.classic.v1')
  assert.deepEqual(f.actions,['rally','rally','rally','rally','shelter'])
})

test('displayed research honors remapped grid letters, existing actions and training slots',()=>{
  const slots=[]
  const f=fixture({siteStudy:slot=>{slots.push(slot);return slot!=='S'}})
  f.press('F1')
  f.press('N')
  f.press('Shift+N')
  f.press('W')
  f.press('S')
  assert.deepEqual(slots,['A','S'])
  assert.deepEqual(f.actions,['stop'])
  assert.equal(f.orders[0].type,'archer')
  f.ids[16]={id:16,p:0,type:'worker'}
  f.choose(2,16)
  f.press('N')
  assert.deepEqual(slots,['A','S','A'])
})

test('a building added after a worker leaves the visible farm shortcut active',()=>{
  let grid='q'
  const f=fixture({grid:()=>grid,setGrid:v=>{grid=v}})
  f.ids[16]={id:16,p:0,type:'worker'}
  f.choose(16,2)
  f.press('Shift+N')
  assert.equal(grid,'')
  assert.deepEqual(f.orders,[{type:'farm',batch:true,selected:[16,2]}])
})
