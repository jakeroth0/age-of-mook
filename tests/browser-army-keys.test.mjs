import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers'

const values=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)
}})
globalThis.window=Object.assign(new EventTarget(),{mookBrowser:true})
globalThis.mookBrowser=true
const dom={'#app':{},'#dialog':{open:false},'#notices':{}}
globalThis.document={addEventListener(){},querySelector:s=>dom[s]||null}
test.mock.method(globalThis,'setTimeout',(...args)=>delay(...args).unref())
const {battleKeys}=await import('../public/game/controls.js')
const {binding,proposeBinding,setKeyProfile}=await import('../public/game/keymap.js')

const groups={armySpears:['spears','S'],armyRanged:['ranged','D'],armyCavalry:['cavalry','F'],armySiege:['siege','G']}
function fixture(units=['spear','archer','rider','siege']){
  const list=units.map((type,id)=>({id,type,p:0,hp:10})),calls=[]
  const handle=battleKeys({
    g:{ids:list,players:[{faction:'mooks',age:2}]},pid:0,keys:new Set(),mine:()=>list,at:()=>[list[0]],
    building:()=>false,mode:()=>'',grid:()=>'',select(){},army:()=>list,
    armyGroup:id=>calls.push(id),useOrder:id=>calls.push(id),findArmy:()=>calls.push('army')
  })
  return {calls,press(letter,extra={}){
    const e={code:'Key'+letter,key:letter,ctrlKey:true,shiftKey:true,altKey:false,preventDefault(){this.defaultPrevented=true},...extra}
    handle(e)
    return !!e.defaultPrevented
  }}
}

test('Ctrl+Shift with S D F G selects a troop class in both layouts, beside C for the whole army',()=>{
  for(const profile of ['original','classic']){
    setKeyProfile(profile)
    const {calls,press}=fixture()
    for(const [action,[id,letter]] of Object.entries(groups)){
      assert.equal(binding(action),'Ctrl+Shift+'+letter)
      assert.ok(press(letter))
      assert.equal(calls.pop(),id)
      assert.ok(press(letter,{repeat:true}),'held keys never reach a browser command')
      assert.deepEqual(calls,[])
    }
    press('C')
    assert.deepEqual(calls,['army'])
  }
})

test('the new keys can be remapped and never collide with an existing default',()=>{
  setKeyProfile('classic')
  for(const action of Object.keys(groups)){
    const same=proposeBinding(action,binding(action))
    assert.ok(!same.error&&!same.conflict,action)
    const {layout,error}=proposeBinding(action,'Alt+Z')
    assert.ok(!error)
    assert.equal(layout[action],'Alt+Z')
  }
})

test('a player who already uses one of these chords keeps it after updating',async()=>{
  values.set('aom.bindings.classic.v1',JSON.stringify({deeds:'Ctrl+Shift+F'}))
  values.set('aom.hotkeys.profile','classic')
  const {binding:fresh}=await import('../public/game/keymap.js?army-update')
  assert.equal(fresh('deeds'),'Ctrl+Shift+F')
  assert.equal(fresh('armyCavalry'),'Unbound')
  assert.equal(fresh('armyRanged'),'Ctrl+Shift+D')
  values.clear()
})

test('a macro can send one troop class and stops when there is none',()=>{
  setKeyProfile('classic')
  const alt={code:'Digit4',key:'4',ctrlKey:false,shiftKey:false,altKey:true}
  values.set('aom.macros.classic.v1',JSON.stringify(['','','','Ctrl+Shift+D A','','','','','']))
  const full=fixture()
  full.press('4',alt)
  assert.deepEqual(full.calls,['ranged','attackMove'])
  const none=fixture(['spear','rider'])
  none.press('4',alt)
  // The empty choice explains itself, and the old selection never attacks.
  assert.deepEqual(none.calls,['ranged'])
})
