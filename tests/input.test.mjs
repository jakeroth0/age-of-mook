// Exercise the real shortcut dispatcher, key map and macro parser without a
// canvas, browser or network. Each test gets a separate set of battle callbacks.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers'

const storage = new Map()
const dialog = {open:false}
const notices = {textContent:''}
const players = {clicks:0, click(){ this.clicks++ }}
const dom = {'#app':{},'#dialog':dialog,'#notices':notices,'#players':players}
globalThis.document = {addEventListener(){},querySelector:s=>dom[s]||null}
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))
}})
// Notice dismissal timers shouldn't hold the test process open.
test.mock.method(globalThis,'setTimeout',(...args)=>delay(...args).unref())
const {battleKeys,militaryGrid,schoolChanges}=await import('../public/game/controls.js')
const {binding,actionFor}=await import('../public/game/keymap.js')
const {runMacro}=await import('../public/game/macros.js')

const punctuation={'.':'Period',',':'Comma','/':'Slash',"'":'Quote','?':'Slash'}
function key(label,extra={}){
  const mods=label.split('+'),base=mods.pop()
  const code=punctuation[base]||(/^[A-Z]$/.test(base)?'Key'+base:/^\d$/.test(base)?'Digit'+base:base)
  return {
    code,key:base.length===1?base.toLowerCase():base,ctrlKey:mods.includes('Ctrl'),shiftKey:mods.includes('Shift'),
    altKey:mods.includes('Alt'),metaKey:mods.includes('Meta'),repeat:false,
    defaultPrevented:false,preventDefault(){this.defaultPrevented=true},...extra
  }
}
function fixture(){
  storage.clear();dialog.open=false;players.clicks=0;notices.textContent=''
  delete dom['.in-battle']
  const types=['keep','worker','worker','worker','worker','worker','scout','monk','spear','archer','rider','spear','workshop','barracks','house','barracks','worker','keep']
  const ids=Object.fromEntries(types.map((type,i)=>[i+1,{id:i+1,type,p:i>=16?1:0,progress:1}]))
  for(const [i,resource] of ['food','food','gold'].entries())ids[i+4].order={kind:'gather',resource}
  ids[10].foe=42;ids[11].order={kind:'patrol'};ids[16].progress=.6
  const g={ids,players:[{age:1},{age:1}]}
  const mine=()=>Object.values(ids).filter(u=>u.p===0)
  const unit=e=>['worker','scout','monk','trader','spear','archer','rider'].includes(e.type)
  const army=()=>mine().filter(e=>unit(e)&&!['worker','monk','trader'].includes(e.type))
  const idle=()=>mine().filter(e=>e.type==='worker'&&!e.order)
  const keys=new Set(),cam={x:19,y:37,zoom:1.5}
  const calls=[],products=[],focused=[]
  let selected=[],grid='',mode='',last=null,started=false
  const at=()=>selected.filter(e=>ids[e.id])
  const focus=es=>focused.push(es.map(e=>e.id))
  const clearMode=()=>{mode='';grid=''}
  function select(list,multi=false,go=false){
    selected=list;clearMode()
    if(go)focus(list)
  }
  function cycle(list){
    if(list.length)select([list[(list.indexOf(at()[0])+1)%list.length]],false,true)
  }
  const handle=battleKeys({
    g,pid:0,keys,cam,at,select,mine,cycle,inView:u=>u.id<9,unit,building:u=>!unit(u),
    focus,center:(x,y)=>Object.assign(cam,{x,y}),idle,army,
    findIdle:()=>cycle(idle()),findScout:()=>cycle(mine().filter(u=>u.type==='scout')),
    findArmy:()=>select(army()),findKeep:()=>select([ids[1]]),
    useOrder:order=>{calls.push(order);if(order==='defend')grid='g'},zoom:factor=>cam.zoom*=factor,
    product:(type,batch)=>products.push([type,batch]),clearMode,mode:()=>mode,
    back:()=>started&&!(started=false),
    spellbook:()=>{mode=mode==='book'?'':'book'},armCard:i=>{mode='spell';calls.push(i)},
    setGrid:v=>{grid=v},grid:()=>grid,latest:()=>last,
    ping:only=>calls.push(only?'self-pin':'pin'),lastPing:()=>calls.push('jump'),
    ...Object.fromEntries(['fieldMap','powerMode','menu','help','startView','resume','editBindings','cancelTrain','follow','raid','production','deeds']
      .map(name=>[name,()=>calls.push(name)]))
  })
  const press=(label,extra)=>{const e=key(label,extra);handle(e);return e.defaultPrevented}
  return {g,keys,cam,calls,products,focused,press,grid:()=>grid,choose:(...items)=>select(items.map(i=>ids[i])),
    ids:()=>at().map(u=>u.id),event:position=>{last=position},aim:(v,start=false)=>{mode=v;started=start},tool:()=>mode}
}

test('all default bindings use exact modifiers, physical keys and the Meta equivalent of Ctrl',()=>{
  const defaults={town:'H',idle:'.',allIdle:'Ctrl+.',scout:'/',monk:"'",idleArmy:',',idleTroops:'Ctrl+,',
    army:'Ctrl+Shift+C',villagers:'Ctrl+Shift+V',screen:'Ctrl+A',all:'Ctrl+Shift+A',military:'F1',
    economy:'F2',tech:'F3',landmarks:'F4',focus:'F5',players:'F6',follow:'Home',reset:'Backspace',
    food:'Ctrl+F',gold:'Ctrl+G',atlas:'M',power:'R',pause:'Pause',attack:'A',stop:'S',
    hold:'V',patrol:'P',cancelTrain:'Delete',hotkeys:'F9',trader:'Y',age3:'T',tree:'B',defend:'G',unload:'X',deeds:'L',spellbook:'K'}
  for(const [id,label] of Object.entries(defaults)){
    assert.equal(binding(id),label)
    assert.equal(actionFor(key(label,{key:'other'})),id)
    assert.equal(actionFor(key(label.replace('Ctrl','Meta'))),id)
    assert.equal(actionFor(key(label,{repeat:true})),null)
    assert.equal(actionFor(key(label,{altKey:true})),({patrol:'production',town:'personalPing',defend:'ping'})[id]??null)
  }
  for(const label of ['Escape','Tab','Enter','ArrowLeft','Q','Shift+W','E','Alt+1'])assert.equal(actionFor(key(label)),null)
})

test('team, self and jump shortcuts leave the selection intact',()=>{
  const b=fixture()
  b.choose(1)
  for(const [id,label] of Object.entries({ping:'Alt+G',personalPing:'Alt+H',lastPing:'Alt+J'})){
    assert.equal(binding(id),label)
    assert.equal(actionFor(key(label)),id)
    assert.equal(actionFor(key(label,{repeat:true})),null)
    assert.ok(b.press(label))
  }
  assert.deepEqual(b.calls,['pin','self-pin','jump'])
  assert.deepEqual(b.ids(),[1])
})

test('stored grid layouts, chat, and last-event bindings coexist with global orders',async t=>{
  storage.set('aom.bindings.v1',JSON.stringify({gridQ:'N',gridW:'E',gridE:'W',chat:'Q',chatAll:'Shift+Q',latest:'Ctrl+Space'}))
  t.after(()=>storage.clear())
  const custom=await import('../public/game/keymap.js?grid-layout')
  assert.equal(custom.gridText('Q Q house · W scout · E monk'),'N N house · E scout · W monk')
  assert.equal(custom.gridSlot('N'),'Q')
  assert.equal(custom.gridSlot('Q'),undefined)
  assert.equal(custom.chatFor(key('Q')),'chat')
  assert.equal(custom.chatFor(key('Shift+Q')),'chatAll')
  assert.equal(custom.chatFor(key('Q',{repeat:true})),null)
  assert.equal(custom.chatFor(key('Q',{target:{isContentEditable:true}})),null)
  assert.equal(custom.chatFor(key('Enter')),null)
  assert.equal(custom.actionFor(key('Q')),null)
  assert.equal(custom.actionFor(key('Space')),null)
  assert.equal(custom.actionFor(key('Ctrl+Space')),'latest')
  assert.equal(custom.actionFor(key('A')),'attack')
})

test('a proposed swap or invalid edit never mutates the active shortcuts',async()=>{
  const {proposeBinding}=await import('../public/game/keymap.js')
  const swap=proposeBinding('town','A')
  assert.equal(swap.conflict,'attack')
  assert.equal(swap.layout.attack,'H')
  assert.equal(swap.layout.town,'A')
  assert.ok(swap.swap)
  assert.equal(binding('town'),'H')
  const grid=proposeBinding('gridW','Q')
  assert.equal(grid.layout.gridW,'Q')
  assert.equal(grid.layout.gridQ,'W')
  assert.equal(binding('gridQ'),'Q')
  for(const [id,combo] of [['gridE','Shift+E'],['gridQ',null],['gridQ','H'],['chat','W'],['town','Alt+D'],['town','Shift+E']]){
    assert.ok(proposeBinding(id,combo).error,id+' '+combo)
  }
  assert.equal(proposeBinding('town',null).layout.town,null)
})

test('corrupted grid layouts cannot shadow other shortcuts or duplicate a production slot',async t=>{
  t.after(()=>storage.clear())
  for(const [n,layout] of [{gridW:'Q'},{gridQ:'H'},{gridE:'Ctrl+N'},{gridS:null},{chat:'W'}].entries()){
    storage.set('aom.bindings.v1',JSON.stringify(layout))
    const custom=await import('../public/game/keymap.js?invalid-grid-'+n)
    assert.equal(custom.gridText('Q W E S'),'Q W E S')
    assert.equal(custom.actionFor(key('H')),'town')
    assert.equal(custom.chatFor(key('Enter')),'chat')
  }
})

test('text fields, composition and handled events suppress both fixed and remapped battle keys',()=>{
  const b=fixture()
  b.choose(1)
  for(const extra of [{target:{matches:()=>true}},{target:{isContentEditable:true}},{isComposing:true},{defaultPrevented:true},{getModifierState:()=>true}]){
    for(const k of ['Q','Shift+Q','Escape','F9','F10','Alt+1','Alt+G','ArrowLeft','.','A'])b.press(k,extra)
  }
  assert.deepEqual(b.ids(),[1])
  assert.deepEqual(b.calls,[])
  assert.deepEqual(b.products,[])
  assert.equal(b.keys.size,0)
})

test('selection shortcuts filter by ownership, activity, visibility, resource and construction progress',()=>{
  const b=fixture()
  const cases=[['H',[1]],['.',[2]],['.',[3]],['Ctrl+.',[2,3]],['/',[7]],["'",[8]],
    [',',[7]],['Ctrl+,',[7,9,12]],['Ctrl+Shift+C',[7,9,10,11,12]],['Ctrl+Shift+V',[2,3,4,5,6]],
    ['Meta+A',[2,3,4,5,6,7,8]],['Ctrl+Shift+A',[2,3,4,5,6,7,8,9,10,11,12]],
    ['Ctrl+F',[4]],['Ctrl+F',[5]],['Ctrl+G',[6]],['F1',[14,13]],['F2',[1,15]],['F3',[13]],['F4',[1]]]
  for(const [label,expected] of cases){
    assert.ok(b.press(label),label)
    assert.deepEqual(b.ids(),expected,label)
  }
})

test('group save, append, union, double-tap, number pad, deceased members and clearing',()=>{
  const b=fixture()
  b.choose(9,10,17);b.press('Ctrl+1')
  b.choose(10,11);b.press('Ctrl+Shift+1')
  b.choose(1);b.press('1');assert.deepEqual(b.ids(),[9,10,11])
  b.press('Numpad1');assert.deepEqual(b.focused,[[9,10,11]])
  b.choose(11,12);b.press('Shift+1');assert.deepEqual(b.ids(),[11,12,9,10])
  delete b.g.ids[9]
  b.press('1');assert.deepEqual(b.ids(),[10,11])
  b.choose();b.press('Meta+1');b.choose(7);b.press('1');assert.deepEqual(b.ids(),[7])
  b.choose(1,14);b.press('Ctrl+0');b.choose();b.press('0');assert.deepEqual(b.ids(),[1,14])
})

test('Ctrl+Alt+number and Ctrl+Backspace remove selected members without disturbing the selection',()=>{
  const b=fixture()
  b.choose(9,10,11);b.press('Ctrl+1')
  b.choose(9,10,12);b.press('Ctrl+0')
  b.choose(9)
  assert.equal(b.press('Ctrl+Alt+1',{target:{matches:()=>true}}),false)
  assert.equal(b.press('Ctrl+Alt+1'),true)
  assert.deepEqual(b.ids(),[9])
  b.press('1');assert.deepEqual(b.ids(),[10,11])
  b.press('0');assert.deepEqual(b.ids(),[9,10,12])
  b.choose(10)
  assert.equal(b.press('Ctrl+Backspace'),true)
  assert.deepEqual(b.ids(),[10])
  b.press('1');assert.deepEqual(b.ids(),[11])
  b.press('0');assert.deepEqual(b.ids(),[9,12])
  assert.deepEqual(b.calls,[])
})

test('Tab treats a specialist as a distinct selection from its base type',()=>{
  const b=fixture()
  b.g.ids[12].variant='guard'
  b.choose(9,12)
  b.press('Tab');assert.deepEqual(b.ids(),[9])
  b.press('Tab');assert.deepEqual(b.ids(),[12])
  b.press('Tab');assert.deepEqual(b.ids(),[9,12])
})

test('Tab and Shift+Tab cycle types then restore the original mixed selection',()=>{
  const b=fixture()
  b.choose(9,10,11,12)
  for(const group of [[9,12],[10],[11],[9,10,11,12]]){b.press('Tab');assert.deepEqual(b.ids(),group)}
  b.press('Shift+Tab');assert.deepEqual(b.ids(),[11])
  b.choose(3,9);b.press('Tab');assert.deepEqual(b.ids(),[3])
})

test('context grid dispatches Town Center, mixed military buildings, workshop, five-unit training and cancellation',()=>{
  const b=fixture()
  b.g.ids[19]={id:19,type:'range',p:0,progress:1}
  b.g.ids[20]={id:20,type:'stable',p:0,progress:1}
  for(const code of ['H','Q','W','E'])b.press(code)
  b.g.players[0].age=2
  for(const code of ['E','F1','Shift+Q','W','E','F3','Q','Delete'])b.press(code)
  assert.deepEqual(b.products,[['worker',false],['scout',false],['age',false],['monk',false],
    ['spear',true],['archer',false],['rider',false],['siege',false]])
  assert.deepEqual(b.calls,['cancelTrain'])
  b.choose(18);b.press('Q')
  b.choose(1);b.press('Q',{repeat:true});b.aim('power');b.press('Q')
  assert.equal(b.products.length,8)
})

test('a selected Workshop offers the Quakehorn shortcut only to Josh',()=>{
  for(const faction of ['josh','husky']){
    const b=fixture()
    Object.assign(b.g.players[0],{age:3,faction})
    b.choose(13)
    b.press('Z')
    assert.deepEqual(b.products,faction==='josh'?[['behemoth',false]]:[])
  }
})

test('villager submenus take precedence over attack and stop and can be cancelled',()=>{
  const b=fixture()
  b.g.players[0].age=2
  b.press('Ctrl+.')
  for(const [first,second] of [['Q','Q'],['Q','S'],['Q','Z'],['E','A']]){
    b.press(first);assert.equal(b.grid(),first.toLowerCase())
    b.press(second);assert.equal(b.grid(),'')
  }
  assert.deepEqual(b.products.map(([type])=>type),['house','barracks','tower','workshop'])
  assert.deepEqual(b.calls,[])
  b.press('Q');b.press('Escape');assert.equal(b.grid(),'')
  b.press('S');b.press('A');assert.deepEqual(b.calls,['stop','attackMove'])
  b.press('Escape');assert.deepEqual(b.ids(),[])
  b.press('Escape');assert.equal(b.calls.at(-1),'menu')
})

test('Escape lets go of the start of a wall before it puts the tool away',()=>{
  const {press,choose,aim,tool,ids}=fixture()
  choose(2)
  aim('build',true)
  assert.ok(press('Escape'))
  assert.equal(tool(),'build')
  assert.ok(press('Escape'))
  assert.equal(tool(),'')
  assert.deepEqual(ids(),[2])
  press('Escape')
  assert.deepEqual(ids(),[])
})

test('camera bookmarks retain zoom and position; Space prioritizes the latest event',()=>{
  const b=fixture()
  b.choose(10);b.press('Space');assert.deepEqual(b.focused,[[10]])
  b.press('Ctrl+F4');b.event({x:45,y:58});b.press('Space');b.press('Minus')
  assert.deepEqual(b.cam,{x:45,y:58,zoom:1.5*.86})
  b.press('Shift+F4');assert.deepEqual(b.cam,{x:19,y:37,zoom:1.5})
  b.press('F5');assert.deepEqual(b.focused,[[10],[10]])
  b.press('ArrowRight');b.press('Alt+W')
  assert.ok(b.keys.has('arrowright')&&b.keys.has('w'))
})

test('orders and menus dispatch once; open dialogs suppress battle keys except map close',()=>{
  const b=fixture()
  b.choose(9)
  for(const code of ['A','S','V','P','R','Home','Backspace','F6','F9','Pause','F10','M'])b.press(code)
  b.press('R',{repeat:true})
  assert.deepEqual(b.calls,['attackMove','stop','hold','patrol','powerMode','follow','startView','editBindings','menu','menu','fieldMap'])
  assert.equal(players.clicks,1)
  dialog.open=true
  b.press('H');b.press('M');b.press('Alt+1')
  assert.deepEqual(b.ids(),[9]);assert.equal(b.calls.at(-1),'fieldMap');assert.deepEqual(b.products,[])
  dom['.in-battle']={}
  b.press('M');assert.equal(b.calls.at(-1),'resume')
  dialog.open=false
})

test('stock Alt macros dispatch their real inputs once, with custom macros restricted to known steps',()=>{
  const b=fixture()
  b.press('Alt+1');b.press('Alt+1',{repeat:true});b.press('Alt+2');b.press('Alt+3')
  assert.deepEqual(b.products,[['worker',false],['worker',false],['barracks',false],['spear',true]])
  const rows=['Ctrl+Shift+C A','H UNKNOWN Q','H Q Q Q Q Q Q Q Q','Alt+1','H W','H E','. Q Z','',null]
  storage.set('aom.macros.v1',JSON.stringify(rows))
  b.press('Alt+1')
  assert.deepEqual(b.ids(),[7,9,10,11,12]);assert.deepEqual(b.calls,['attackMove'])
  for(const digit of ['2','3','4','8','9'])assert.equal(runMacro(digit,()=>assert.fail('Invalid macro executed')),false)
  b.press('Alt+5');b.press('Alt+6');b.press('Alt+7')
  assert.deepEqual(b.products.slice(-3),[['scout',false],['age',false],['tower',false]])
  assert.equal(runMacro('5',()=>assert.equal(runMacro('5',()=>assert.fail('Nested macro ran')),false)),true)
})

test('a macro that cannot select its target never trains at an unrelated building',()=>{
  const b=fixture()
  b.choose(1)
  for(const id of [2,3])b.g.ids[id].order={kind:'gather',resource:'food'}
  b.press('Alt+2')
  delete b.g.ids[14];delete b.g.ids[13]
  b.press('Alt+3')
  storage.set('aom.macros.v1',JSON.stringify(['4 Q','','','','','','','','']))
  b.press('Alt+1')
  assert.deepEqual(b.products,[])
  assert.deepEqual(b.calls,[])
})

test('preferences carry over on the same origin and new values take priority',async()=>{
  storage.clear()
  const {read,save}=await import('../public/game/common.js')
  storage.set('mw.clan','burd')
  assert.equal(read('clan','mooks'),'burd')
  save('clan','josh')
  assert.equal(storage.get('aom.clan'),'josh')
  assert.equal(read('clan','mooks'),'josh')
  storage.clear()
})

test('restored bindings honor overrides and clears, while corrupt or duplicate preferences fall back to defaults',async()=>{
  storage.set('aom.bindings.v1',JSON.stringify({town:'Ctrl+Shift+Alt+J',scout:null,army:'K'}))
  const next=await import('../public/game/keymap.js?input-custom')
  assert.equal(next.actionFor(key('Ctrl+Shift+Alt+J')),'town')
  assert.equal(next.actionFor(key('Ctrl+Shift+J')),null)
  assert.equal(next.actionFor(key('H')),null)
  assert.equal(next.actionFor(key('/')),null)
  assert.equal(next.binding('scout'),'Unbound')
  assert.equal(next.actionFor(key('K')),'army')
  for(const [i,data] of ['invalid JSON','{"town":"Ctrl+H"}','{"town":"A"}'].entries()){
    storage.set('aom.bindings.v1',data)
    const module=await import('../public/game/keymap.js?input-invalid-'+i)
    assert.equal(module.binding('town'),'H')
    assert.equal(module.actionFor(key('A')),'attack')
  }
  storage.clear()
})

test('Option-panning uses key position on Mac and F10 toggles the battle menu',()=>{
  const b=fixture()
  b.press('Alt+W',{key:'∑'})
  assert.deepEqual([...b.keys],['w'])
  dialog.open=true
  b.press('F10')
  assert.deepEqual(b.calls,[])
  dom['#continue']={}
  b.press('F10');b.press('Pause')
  assert.deepEqual(b.calls,['resume','resume'])
  delete dom['#continue'];dialog.open=false
})

test('empty resource groups abort the macro before it trains from a prior selection',()=>{
  const b=fixture()
  b.choose(1)
  for(const n of [4,5,6])delete b.g.ids[n]
  storage.set('aom.macros.v1',JSON.stringify(['Ctrl+F Q','Ctrl+B W','Ctrl+G E','','','','','','']))
  for(const digit of ['1','2','3'])b.press('Alt+'+digit)
  assert.deepEqual(b.products,[])
})

test('market, trader, monastery and final age key preserve the TC monk and clan power controls',()=>{
  const b=fixture()
  for(const [i,type] of ['market','monastery','trader','trader'].entries()){
    b.g.ids[i+20]={id:i+20,type,p:0,progress:1}
  }
  b.g.ids[22].order={kind:'trade'}
  b.press('H');b.press('T')
  assert.deepEqual(b.products,[])
  b.g.players[0].age=2
  for(const key of ['T','R','E'])b.press(key)
  b.g.players[0].age=3
  for(const key of ['T','E','.','E','S','E','D'])b.press(key)
  b.choose(20);b.press('Shift+Q')
  b.choose(21);b.press('Q')
  assert.deepEqual(b.products,[['age3',false],['monk',false],['monk',false],['market',false],['monastery',false],['trader',true],['monk',false]])
  assert.deepEqual(b.calls,['powerMode'])
  b.press('F2');assert.deepEqual(b.ids(),[1,20,21,15])
  b.press('Y');assert.deepEqual(b.ids(),[23])
  b.press('Y');assert.deepEqual(b.ids(),[22])
  b.press('Ctrl+M');assert.deepEqual(b.ids(),[7,9,10,11,12])
  b.g.players[0].age=2
  storage.set('aom.macros.v1',JSON.stringify(['. E D','. E S','H T','','','','','','']))
  for(const digit of [1,2,3])b.press('Alt+'+digit)
  assert.deepEqual(b.products.slice(-3),[['monastery',false],['market',false],['age3',false]])
})

test('new age and trader keys do not reset custom shortcuts saved by earlier builds',async()=>{
  storage.set('aom.bindings.v1',JSON.stringify({army:'T',town:'Y'}))
  const custom=await import('../public/game/keymap.js?legacy-keys')
  assert.equal(custom.binding('army'),'T')
  assert.equal(custom.binding('town'),'Y')
  assert.equal(custom.binding('age3'),'Unbound')
  assert.equal(custom.binding('trader'),'Unbound')
  storage.clear()
})

test('villager military grid places dedicated buildings and limits school shortcuts to Heron',()=>{
  const b=fixture()
  b.choose(2)
  for(const second of ['Q','W','E','D']){
    b.press('W')
    assert.equal(b.grid(),'w')
    b.press(second)
    assert.equal(b.grid(),'')
  }
  assert.deepEqual(b.products.map(([type])=>type),['barracks','range','stable'])
  b.g.players[0].faction='mooks'
  for(const k of ['W','D','Q','D','W','Escape'])b.press(k)
  assert.equal(b.grid(),'')
  assert.deepEqual(b.products.slice(-2),[['school',false],['school',false]])
  storage.set('aom.macros.v1',JSON.stringify(['. W Q','. W W','. W E','. W D','','','','','']))
  for(const d of [1,2,3,4])b.press('Alt+'+d)
  assert.deepEqual(b.products.slice(-4).map(([type])=>type),['barracks','range','stable','school'])
})

test('F1 mixed groups only order paid units from available buildings, Tab cycles to schools',()=>{
  const b=fixture()
  for(const [i,type] of ['range','stable','school','school','stable'].entries()){
    b.g.ids[i+19]={id:i+19,type,p:0,progress:1}
  }
  b.g.ids[23].progress=.3
  b.choose(14)
  for(const k of ['Q','W','E'])b.press(k)
  assert.deepEqual(b.products,[['spear',false]])
  b.choose(19);b.press('Q')
  b.choose(20);b.press('Shift+Q')
  assert.deepEqual(b.products.slice(-2),[['archer',false],['rider',true]])
  b.press('F1')
  assert.deepEqual(b.ids(),[14,19,20,13,21,22])
  const selected=()=>b.ids().map(id=>b.g.ids[id])
  assert.equal(militaryGrid(selected()).automatic,false)
  for(const k of ['Q','W','E','Shift+T'])b.press(k)
  assert.deepEqual(b.products.slice(-4),[['spear',false],['archer',false],['rider',false],['siege',true]])
  b.press('Shift+Tab')
  assert.deepEqual(b.ids(),[21,22])
  assert.equal(militaryGrid(selected()).automatic,true)
  for(const k of ['Shift+Q','W','E','T'])b.press(k)
  assert.deepEqual(b.products.slice(-4),[['spear',false],['archer',false],['rider',false],['siege',false]])
  assert.deepEqual(b.calls,[])
  storage.set('aom.macros.v1',JSON.stringify(['F1 Shift+T','','','','','','','','']))
  b.press('Alt+1')
  assert.deepEqual(b.products.at(-1),['siege',true])
  for(const id of [14,19,20,13])delete b.g.ids[id]
  const count=b.products.length
  storage.clear()
  b.press('Alt+3')
  assert.equal(b.products.length,count)
})

test('school group changes preserve active training when synchronizing, then pause and resume together',()=>{
  const a={autoType:'spear',paused:false},b={autoType:'spear',paused:true},c={autoType:'archer',paused:false}
  const schools=[a,b,c]
  assert.deepEqual(schoolChanges(schools,'spear'),[b,c])
  assert.deepEqual(schoolChanges(schools,'archer'),[a,b])
  assert.deepEqual(schoolChanges(schools,'rider'),schools)
  assert.deepEqual(schoolChanges([a],'spear'),[a])
  assert.deepEqual(schoolChanges([b],'spear'),[b])
  c.autoType='spear';b.paused=false
  assert.deepEqual(schoolChanges(schools,'spear'),schools)
  for(const e of schools)e.paused=true
  assert.deepEqual(schoolChanges(schools,'spear'),schools)
})


test('farm, defense, and advanced grids keep construction keys ahead of global shortcuts',()=>{
  const b=fixture()
  b.choose(2)
  for(const [key,submenu] of [['Q','F'],['G','QWERC'],['E','QS']]){
    for(const k of submenu){
      b.press(key)
      assert.equal(b.grid(),key.toLowerCase())
      b.press(k)
      assert.equal(b.grid(),'')
    }
  }
  assert.deepEqual(b.products.map(a=>a[0]),['farm','palisade','gate','wall','stonegate','castle','blacksmith','market'])
  assert.deepEqual(b.calls,Array(5).fill('defend'))
  b.press('G');b.press('Escape');assert.equal(b.grid(),'')
  b.choose(9);b.press('G');b.press('X');assert.equal(b.grid(),'')
  b.press('B');b.press('H');b.press('X')
  assert.deepEqual(b.calls.slice(-2),['tree','unload'])
  b.g.players[0].age=3
  b.press('T');assert.equal(b.products.length,8)
})

test('new construction and mining shortcuts select only eligible field and research targets',()=>{
  const b=fixture()
  for(const [i,type] of ['blacksmith','market','farm','blacksmith'].entries()){
    b.g.ids[i+19]={id:i+19,type,p:i===3?1:0,progress:1}
  }
  b.g.ids[5].order={kind:'gather',resource:'gold'}
  b.press('Ctrl+G');assert.deepEqual(b.ids(),[5])
  b.press('F3');assert.deepEqual(b.ids(),[19,13])
  b.press('F2');assert.deepEqual(b.ids(),[1,20,15,21])
  storage.set('aom.macros.v1',JSON.stringify(['. Q F','. G Q','. G W','. G E','. G R','. G C','. E Q','. E S','H X']))
  for(let i=1;i<=9;i++)b.press('Alt+'+i)
  assert.deepEqual(b.products.map(a=>a[0]),['farm','palisade','gate','wall','stonegate','castle','blacksmith','market'])
  assert.equal(b.calls.at(-1),'unload')
})

test('Monument is an Open victory option and leaves the field map shortcut available in Conquest',()=>{
  const b=fixture()
  b.choose(2)
  b.press('G');b.press('M')
  assert.equal(b.calls.at(-1),'fieldMap')
  assert.equal(b.products.length,0)
  b.g.objectives=true
  b.press('G');b.press('M')
  assert.deepEqual(b.products,[['monument',false]])
  b.g.ids[22]={id:22,type:'monument',p:0,progress:1}
  b.press('F4')
  assert.deepEqual(b.ids(),[1,22])
})

test('F trains the paid specialist for a single building type and leaves schools and mixed grids alone',()=>{
  const b=fixture()
  for(const [i,type] of ['range','school','stable','range'].entries())b.g.ids[19+i]={id:19+i,type,p:0,progress:1}
  b.choose(14);b.press('F')
  b.choose(19,22);b.press('Shift+F')
  b.choose(13);b.press('F')
  b.choose(20);b.press('F')
  b.choose(21);b.press('F')
  b.press('F1');b.press('F')
  assert.deepEqual(b.products,[['guard',false],['crossbow',true],['ram',false]])
})


test('raid and production shortcuts keep patrol separate and release the old quarry hotkey',()=>{
  const a=fixture()
  a.choose(9)
  assert.equal(binding('production'),'Alt+P')
  assert.equal(binding('raid'),'J')
  assert.equal(a.press('Alt+P'),true)
  assert.equal(a.press('J'),true)
  a.press('P')
  assert.deepEqual(a.calls,['production','raid','patrol'])
  assert.equal(actionFor(key('Ctrl+J')),null)
  assert.deepEqual(a.ids(),[9])
})

test('new notification shortcuts leave older saved player bindings intact',async()=>{
  storage.set('aom.bindings.v1',JSON.stringify({army:'Alt+P',town:'J',tree:'L',focus:'K'}))
  const saved=await import('../public/game/keymap.js?old-j-p')
  assert.equal(saved.actionFor(key('J')),'town')
  assert.equal(saved.actionFor(key('Alt+P')),'army')
  assert.equal(saved.binding('production'),'Unbound')
  assert.equal(saved.binding('raid'),'Unbound')
  assert.equal(saved.actionFor(key('L')),'tree')
  assert.equal(saved.binding('deeds'),'Unbound')
  assert.equal(saved.actionFor(key('K')),'focus')
  assert.equal(saved.binding('spellbook'),'Unbound')
  storage.clear()
})

test('clan deeds toggle in the field and preserve selection without closing other dialogs',()=>{
  const b=fixture()
  b.choose(5)
  assert.equal(b.press('L'),true)
  dialog.open=true
  assert.equal(b.press('L'),false)
  dom['.deed-book.in-field']={}
  assert.equal(b.press('L'),true)
  assert.equal(b.press('L',{repeat:true}),false)
  assert.deepEqual(b.ids(),[5])
  assert.deepEqual(b.calls,['deeds','resume'])
  delete dom['.deed-book.in-field']
  dialog.open=false
})

test('deed tracker keeps the earned count through replay without replaying old unlock messages',async t=>{
  const {deedTracker}=await import('../public/game/deed-ui.js')
  const {award,DEEDS}=await import('../public/game/deeds.js')
  const label={},classes=new Set(),message={setAttribute(){},innerHTML:''}
  document.createElement=()=>message
  dialog.querySelector=()=>null
  dom['#deeds']={querySelector:()=>label,after(){},setAttribute(){},dataset:{},
    classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)}}
  t.after(()=>{delete dom['#deeds'];delete document.createElement;delete dialog.querySelector})
  const me={faction:'mooch'},other={faction:'mooch'}
  const update=deedTracker(me,{})
  update(0,true)
  award(other,'pride')
  update(1,true)
  assert.equal(label.textContent,'Deeds 0/3')
  award(me,'pride')
  update(1500,true)
  assert.equal(label.textContent,'Deeds 1/3')
  assert.equal(message.innerHTML,'')
  award(me,'heist')
  update(1501,true)
  assert.equal(label.textContent,'Deeds 2/3')
  assert.ok(message.innerHTML.includes(DEEDS.mooch.goals[1].title))
  assert.ok(!message.innerHTML.includes(DEEDS.mooch.goals[2].quote))
  message.onanimationend()
  award(me,'heist')
  update(1502,true)
  assert.equal(classes.size,0)
})

test('only Husky uses hand keys while the spellbook is open; groups survive casting and cancel',()=>{
  const b=fixture()
  b.choose(1);b.press('Ctrl+1');b.choose(2);b.press('K');b.press('1')
  assert.deepEqual(b.ids(),[1])
  b.g.players[0].book={hand:[0,1,2]}
  b.choose(3);b.press('K');b.press('1',{repeat:true});b.press('1')
  assert.deepEqual(b.ids(),[3])
  b.press('Escape');b.press('K');b.press('2');b.press('Escape')
  b.press('K');b.press('3',{code:'Numpad3'});b.press('Escape')
  assert.deepEqual(b.calls,[0,1,2])
  assert.deepEqual(b.ids(),[3])
  b.press('K');b.press('K');b.press('1')
  assert.deepEqual(b.ids(),[1])
})

test('building badges name the active step and keep the canonical shortcut for direct buttons',async()=>{
  const {buildBinding,plans}=await import('../public/game/controls.js')
  for(const [menu,plan] of Object.entries(plans)){
    for(const [key,type] of Object.entries(plan))assert.equal(buildBinding(type,menu,'G'),key)
  }
  assert.equal(buildBinding('house','','G'),'Q Q')
  assert.equal(buildBinding('tower','','G'),'Q Z')
  assert.equal(buildBinding('gate','','Ctrl+G'),'Ctrl+G W')
  assert.equal(buildBinding('wall','','Unbound'),'')
  assert.equal(buildBinding('house','e','G'),'')
  assert.equal(buildBinding('worker','','G'),'')
})

test('browser zoom chords and repeating function keys do not escape active gameplay',()=>{
  const b=fixture()
  for(const key of ['Ctrl+Equal','Ctrl+Shift+Equal','Ctrl+NumpadAdd','Ctrl+NumpadSubtract','Ctrl+Minus']){
    const before=b.cam.zoom
    assert.equal(b.press(key),true)
    const ratio=/Minus|Subtract/.test(key)?.86:1.17
    assert.equal(b.cam.zoom,before*ratio)
    assert.equal(b.press(key,{repeat:true}),true)
    assert.equal(b.cam.zoom,before*ratio)
    assert.equal(b.press(key,{target:{matches:()=>true}}),false)
    assert.equal(b.press(key,{isComposing:true}),false)
  }
  assert.equal(b.press('F5',{repeat:true}),true)
  assert.equal(b.press('Ctrl+F',{repeat:true}),true)
  assert.equal(b.press('L',{repeat:true}),false)
})

test('browser alternatives can set control groups without a native Ctrl event',()=>{
  const b=fixture()
  b.choose(9,10)
  assert.equal(b.press('Shift+Alt+2'),true)
  b.choose(11);b.press('2')
  assert.deepEqual(b.ids(),[9,10])
  assert.equal(b.press('Backquote'),true)
  assert.equal(b.press('4'),true)
  b.choose(11)
  b.press('Shift+4')
  // Focusing a text input also releases the temporary modifier.
  assert.equal(b.press('A',{target:{matches:()=>true}}),false)
  b.choose();b.press('4')
  assert.deepEqual(b.ids(),[9,10,11])
})
