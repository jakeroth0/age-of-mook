// The card and its switches, on a page made of a few plain objects.
import {test} from 'node:test'
import assert from 'node:assert/strict'

function element(id=''){
  const names=new Set(),parts=new Map()
  return {
    id,hidden:false,dataset:{},style:{},attributes:{},textContent:'',innerHTML:'',offsetHeight:13,
    classList:{add:n=>names.add(n),remove:n=>names.delete(n),contains:n=>names.has(n),
      toggle(n,on=!names.has(n)){on?names.add(n):names.delete(n);return on}},
    setAttribute(k,v){this.attributes[k]=v},getAttribute(k){return this.attributes[k]??null},
    querySelector(s){if(!parts.has(s))parts.set(s,element());return parts.get(s)},
    get parentElement(){return this.querySelector(':parent')},
    prepend(){},insertAdjacentHTML(){},closest(){return null}
  }
}
const page=new Map(),storage=new Map()
const find=s=>{if(!page.has(s))page.set(s,element(s.replace('#','')));return page.get(s)}
let switches=[],commands=[],phone=true
globalThis.document={addEventListener(){},querySelector:find,createElement:()=>element(),
  querySelectorAll:s=>s.startsWith('[data-helper')?switches.filter(b=>s.includes('"'+b.dataset.helper+'"')):s.startsWith('#orders')?commands:[]}
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))}})
globalThis.mookBrowser=true
globalThis.matchMedia=()=>({matches:phone})
const {createCoach}=await import('../public/game/coach-ui.js')
const {helping,setHelper,onHelper,helperButton}=await import('../public/game/assist-switches.js')
const {createGame,command,cost,place,updateSight}=await import('../public/game/sim.js')

function field(t,{handheld=true,practice=false}={}){
  page.clear();storage.clear();switches=[];commands=[]
  phone=handheld
  let now=0
  t.mock.method(performance,'now',()=>now)
  const g=createGame({seed:11,map:'campus',landmarks:true,objectives:true,players:[{faction:'mooks'},{faction:'burd'}]}),p=g.players[0]
  const sent=[],opened=[],left=new AbortController()
  const coach=createCoach({g,p,handheld,practice,world:{camera:{zoom:1},screen:(x,y)=>({x,y})},auto:()=>true,symbol:r=>'<'+r+'>',
    signal:left.signal,advance:()=>opened.push(g.tick),
    carry:plan=>{sent.push(plan);return plan.orders.every(cmd=>command(g,0,cmd)===undefined)}})
  t.after(()=>left.abort())
  const run=(n,busy=false)=>{for(let i=0;i<n;i++){g.tick++;now+=100;coach.look();coach.update(busy)}}
  const card=find('#coach-card')
  return {g,p,coach,sent,opened,left,run,card,wait:ms=>{now+=ms},tap:()=>find('#coach-act').onclick(),skip:()=>find('#coach-skip').onclick(),
    title:()=>card.querySelector('b').textContent,why:()=>card.querySelector('span i').textContent,price:()=>card.querySelector('em').innerHTML}
}

test('both helpers start on for a phone and off with a keyboard, and the choice is remembered',()=>{
  storage.clear()
  for(const kind of ['coach','help']){
    phone=true;assert.equal(helping(kind),true)
    phone=false;assert.equal(helping(kind),false)
    const heard=[],stop=onHelper((...news)=>heard.push(news))
    const b=Object.assign(element(kind+'-menu'),{dataset:{helper:kind}})
    switches=[b]
    setHelper(kind,true)
    assert.equal(helping(kind),true)
    assert.equal(b.getAttribute('aria-pressed'),'true')
    assert.match(b.querySelector('span').textContent,/ · On$/)
    phone=true
    setHelper(kind,false)
    assert.equal(helping(kind),false)
    stop()
    setHelper(kind,true)
    assert.deepEqual(heard,[[kind,true],[kind,false]])
    assert.match(helperButton(kind,kind+'-menu'),new RegExp('data-helper="'+kind+'"'))
  }
  storage.clear()
})

test('one tap on the chip sends the orders and says so, then it leaves',t=>{
  const s=field(t)
  s.run(29)
  assert.equal(s.card.hidden,true)
  s.run(20)
  assert.equal(s.card.hidden,false)
  assert.equal(s.title(),'Scout the map')
  assert.equal(s.why(),'Find gold, relics and enemies')
  assert.equal(s.price(),'')
  s.tap()
  assert.equal(s.sent.length,1)
  assert.equal(s.g.entities.find(e=>e.p===0&&e.type==='scout').order.kind,'move')
  assert.equal(s.title(),'Scout exploring')
  assert.ok(s.card.classList.contains('done'))
  s.tap()
  assert.equal(s.sent.length,1,'the confirmation is not a button')
  s.run(18)
  assert.ok(s.card.hidden||s.title()!=='Scout exploring')
})

test('a tap meant for the last suggestion does not land on a new one',t=>{
  const s=field(t)
  s.run(45)
  for(let i=0;i<4;i++)place(s.g,'spear',0,s.g.starts[0].x-6+i*.6,s.g.starts[0].y-4)
  for(let i=0;i<3;i++)place(s.g,'rider',1,s.g.starts[0].x+4+i*.6,s.g.starts[0].y+4)
  updateSight(s.g)
  while(!s.card.classList.contains('urgent'))s.run(1)
  s.tap()
  assert.equal(s.sent.length,0)
  s.wait(400)
  s.tap()
  assert.deepEqual(s.sent.map(plan=>plan.id),['defend'])
})

test('it gives way to placement, stays quiet once dismissed and obeys its switch',t=>{
  const s=field(t)
  s.run(45)
  assert.equal(s.card.hidden,false)
  s.run(1,true)
  assert.equal(s.card.hidden,true)
  s.run(1)
  assert.equal(s.card.hidden,false)
  s.skip()
  assert.equal(s.card.hidden,true)
  s.run(300)
  assert.notEqual(s.title(),'Scout exploring')
  setHelper('coach',false)
  s.run(700)
  assert.equal(s.card.hidden,true)
  setHelper('coach',true)
  assert.equal(helping('coach'),true)
  s.run(20)
  assert.equal(s.card.hidden,false)
  s.p.dead=true
  s.run(1)
  assert.equal(s.card.hidden,true)
  assert.equal(s.sent.length,0)
})

test('an age-up shows its price and opens the choice instead of deciding',t=>{
  const s=field(t),price=cost(s.p,'landmark2a')
  Object.assign(s.p,{food:price.food+300,gold:price.gold+300})
  s.g.entities.find(e=>e.p===0&&e.type==='scout').hp=0
  s.run(50)
  assert.equal(s.title(),'Advance to Age II')
  assert.equal(s.price(),'<food>'+price.food+' <gold>'+price.gold)
  s.tap()
  assert.equal(s.opened.length,1)
  assert.equal(s.sent.length,0)
})

test('it points at the matching button, and a phone sandbox is left alone',t=>{
  const s=field(t,{handheld:false})
  storage.set('aom.coach','on')
  setHelper('coach',true)
  const [house,barracks]=['house','barracks'].map(type=>Object.assign(element(),{dataset:{type}}))
  commands=[house,barracks]
  s.g.entities.find(e=>e.p===0&&e.type==='scout').hp=0
  while(s.g.entities.filter(e=>e.p===0&&e.type==='worker').length<8)place(s.g,'worker',0,s.g.starts[0].x,s.g.starts[0].y+4)
  s.run(60)
  while(s.title()!=='Build a barracks'&&s.g.tick<900){if(!s.card.hidden)s.skip();s.run(10)}
  assert.equal(s.title(),'Build a barracks')
  assert.equal(barracks.classList.contains('coach-highlight'),true)
  assert.equal(house.classList.contains('coach-highlight'),false)
  s.run(1,true)
  assert.equal(barracks.classList.contains('coach-highlight'),false)
  const box=field(t,{practice:true})
  box.run(200)
  assert.equal(box.card.hidden,true)
})
