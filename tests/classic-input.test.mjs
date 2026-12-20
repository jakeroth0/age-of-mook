// Use the same flag as the Windows WebView. The browser profile has to
// avoid combinations that close, open or reload browser tabs.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers'

const values=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)
}})
globalThis.window=Object.assign(new EventTarget(),{mookDesktop:true})
const dom={'#app':{},'#dialog':{open:false},'#notices':{}}
globalThis.document={addEventListener(){},querySelector:s=>dom[s]||null}
test.mock.method(globalThis,'setTimeout',(...args)=>delay(...args).unref())
const {battleKeys,buildBinding,militaryGrid,plans}=await import('../public/game/controls.js')
const {binding,chatFor,proposeBinding,setKeyProfile}=await import('../public/game/keymap.js')
const {runMacro}=await import('../public/game/macros.js')
const {construction,emblem}=await import('../public/game/command-grid.js')

test('desktop construction exposes all three groups and honors clan and victory filters',()=>{
  const render=(grid,placing,available)=>construction({grid,placing,available,advance:['landmark'],
    cmdButton:key=>'['+key+']',option:(type,page)=>page+'-'+type+emblem(type),gridKey:k=>k,esc:s=>s})
  const html=render('w',false,()=>true)
  assert.doesNotMatch(html,/undefined/)
  assert.match(html,/era-w era-active/)
  assert.match(html,/\[back\]/)
  for(const page of ['q','w','e']){
    for(const type of Object.values(plans[page]))assert.ok(html.includes(page+'-'+type+'<svg'))
  }
  const placing=render('',true,type=>!['school','monument'].includes(type))
  assert.match(placing,/\[cancel\]/)
  assert.doesNotMatch(placing,/q-school|e-monument/)
  assert.match(placing,/q-farm/)
})

function key(chord,extra){
  const parts=chord.split('+'),k=parts.pop()
  return {code:/^[A-Z]$/.test(k)?'Key'+k:/^\d$/.test(k)?'Digit'+k:k,key:k,
    ctrlKey:parts.includes('Ctrl'),altKey:parts.includes('Alt'),shiftKey:parts.includes('Shift'),
    preventDefault(){this.defaultPrevented=true},...extra}
}
function fixture(){
  const units=['worker','keep','barracks','range','workshop','school','landmark2a','landmark3a']
    .map((type,id)=>({id,type,p:0,progress:id===7?.6:1}))
  const events=[]
  let grid='',selected=[units[0]],groups,group
  const choose=(...ids)=>{selected=ids.map(i=>units[i]);grid=''}
  const keyboard=battleKeys({
    g:{ids:units,objectives:true,players:[{faction:'mooks',age:1}]},pid:0,keys:new Set(),
    mine:()=>units,at:()=>selected,building:u=>u.type!=='worker',mode:()=>'',
    select:items=>choose(...items.map(u=>u.id)),grid:()=>grid,setGrid:g=>{grid=g},clearMode:()=>{grid=''},
    product:(type,batch)=>events.push([type,batch]),useOrder:id=>events.push(id),
    toggleMini:()=>events.push('mini'),fieldMap:()=>events.push('map'),powerMode:()=>events.push('power'),
    production:()=>events.push('queue'),queueMode:()=>events.push('mode'),ping:(personal,type)=>events.push(personal?'self':type||'team'),
    onGroups:(slots,change)=>{groups=slots;group=change;events.push('groups')}
  })
  const press=(label,extra)=>{const e=key(label,extra);keyboard(e);return !!e.defaultPrevented}
  return {press,grid:()=>grid,choose,events,groups,group,selected:()=>selected.map(u=>u.id)}
}

test('new desktop users get classic defaults and each page dispatches its displayed shortcut',()=>{
  assert.equal(binding('minimap'),'M')
  assert.equal(binding('wood'),'Ctrl+W')
  assert.equal(binding('stone'),'Ctrl+S')
  const f=fixture()
  for(const [page,first] of Object.entries({q:'Q',w:'W',e:'E'})){
    for(const [second,type] of Object.entries(plans[page])){
      assert.equal(buildBinding(type,''),first+' '+second)
      assert.ok(f.press(first))
      assert.equal(f.grid(),page)
      assert.equal(buildBinding(type,page),second)
      assert.ok(f.press(second))
      assert.equal(f.grid(),'')
      assert.deepEqual(f.events.pop(),[type,false])
    }
  }
  f.press('R');assert.equal(f.grid(),'r');f.press('Escape')
  assert.equal(f.grid(),'')
  assert.equal(proposeBinding('power','R').layout,undefined)
  assert.equal(proposeBinding('power','Alt+R').error,undefined)
  for(const key of ['F8','Alt+Enter'])assert.match(proposeBinding('power',key).error,/Reserved/)
})

test('one production type offers its specialist with W, mixed sites preserve military slots',()=>{
  const f=fixture()
  for(const [id,unit] of [[2,'guard'],[3,'crossbow'],[4,'ram']]){
    f.choose(id)
    assert.ok(f.press('Shift+W'))
    assert.deepEqual(f.events.pop(),[unit,true])
  }
  f.choose(2,3,4)
  f.press('W')
  assert.deepEqual(f.events.pop(),['archer',false])
  f.press('Tab')
  assert.deepEqual(f.selected(),[2])
  assert.equal(militaryGrid([{type:'barracks',progress:1}]).keys.guard,'W')
})

test('desktop shortcuts distinguish maps, pings, orders and chat without stealing typed text',()=>{
  const f=fixture()
  for(const label of ['M','Alt+M','Alt+R','Alt+P','Ctrl+Shift+Q','Ctrl+E','Ctrl+R','Ctrl+T','Alt+H','G','Ctrl+Shift+R','Shift+A','Shift+D']){
    assert.equal(f.press(label,{target:{matches:()=>true}}),false)
    assert.ok(f.press(label),label)
  }
  assert.deepEqual(f.events,['groups','mini','map','power','queue','mode','team','attack','defend','self','shelter','returnWork','attackMove','patrol'])
  assert.equal(chatFor(key('Enter')),'chat')
  assert.equal(chatFor(key('Shift+Enter')),'chatAll')
  assert.equal(f.press('Ctrl+Q'),false)
  assert.equal(f.press('M',{repeat:true}),false)
})

test('HUD and keyboard share group state and F4 excludes unfinished landmarks',()=>{
  const f=fixture()
  f.press('Ctrl+2')
  f.choose(1)
  f.press('Ctrl+Shift+2')
  assert.deepEqual(f.groups[2],[0,1])
  assert.deepEqual(f.events,['groups','groups','groups'])
  f.group('2',false,false)
  assert.deepEqual(f.selected(),[0,1])
  f.press('F4')
  assert.deepEqual(f.selected(),[1,6])
})

test('profile switches preserve remaps and custom macros without leaking commands',()=>{
  values.set('aom.bindings.v1',JSON.stringify({town:'N'}))
  values.set('aom.macros.v1',JSON.stringify(['N W',...Array(8).fill('')]))
  values.set('aom.macros.classic.v1',JSON.stringify(['H Q',...Array(8).fill('')]))
  const sequence=()=>{
    const result=[]
    assert.ok(runMacro('1',x=>result.push(x.code)))
    return result
  }
  assert.ok(setKeyProfile('original'))
  assert.equal(binding('town'),'N')
  assert.equal(binding('atlas'),'M')
  assert.equal(buildBinding('farm',''),'Q F')
  assert.deepEqual(sequence(),['KeyN','KeyW'])
  assert.ok(setKeyProfile('classic'))
  assert.equal(binding('town'),'H')
  assert.equal(buildBinding('farm',''),'Q A')
  assert.deepEqual(sequence(),['KeyH','KeyQ'])
  assert.equal(values.get('aom.hotkeys.profile'),'classic')
  assert.equal(values.get('aom.bindings.v1'),'{"town":"N"}')
})

test('a Windows user upgrading with custom bindings keeps the original profile',async()=>{
  values.delete('aom.hotkeys.profile')
  values.set('aom.bindings.v1',JSON.stringify({town:'N'}))
  const {classicKeys}=await import('../public/game/common.js?upgrade')
  assert.equal(classicKeys,false)
})

test('Tab changes team chat audience without changing a personal or solo draft',async()=>{
  const {communications}=await import('../public/game/communications.js')
  for(const [format,online] of [['teams',true],['ffa',true],['teams',false]]){
    const nodes={}
    const find=s=>nodes[s]??={value:'',hidden:false,setAttribute(){},focus(){}}
    const input=find('.radio-send input'),audience=find('select')
    document.createElement=()=>({querySelector:find,contains:el=>el===input,remove(){}})
    document.body={append(){}}
    const session=online?{onSignal(){}}:null
    const chat=communications({session,room:{format}})
    const tab=(extra={})=>{
      const e=Object.assign(new Event('keydown',{cancelable:true}),{key:'Tab',...extra})
      Object.defineProperty(e,'target',{value:input})
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    input.value='/112'
    if(format==='teams'&&online){
      assert.ok(tab())
      assert.equal(audience.value,'team')
      assert.ok(tab({repeat:true}))
      assert.equal(audience.value,'team')
      assert.equal(tab({shiftKey:true}),false)
      assert.ok(tab())
      assert.equal(audience.value,'all')
      audience.value='self'
    }
    const before=audience.value
    assert.equal(tab(),false)
    assert.equal(audience.value,before)
    assert.equal(input.value,'/112')
    chat.dispose()
  }
})
