// The phone's one-tap taunt: what it offers, when it speaks up and when it
// keeps out of the way. Time and dice are passed in, so nothing waits.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tauntPill,pickTaunt,glimpse} from '../public/game/taunt-pill.js'
import {TAUNTS,isTaunt} from '../public/game/taunts.js'

function dice(seed=7){
  let n=seed>>>0
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
}
// Just enough of a page for one button.
function page(){
  const element=()=>({textContent:'',hidden:false,attributes:{},classes:new Set(),
    classList:{add(name){this.owner.classes.add(name)},remove(name){this.owner.classes.delete(name)}},
    setAttribute(key,value){this.attributes[key]=value}})
  const button=Object.assign(element(),{b:element(),span:element(),querySelector(name){return this[name]}})
  button.classList.owner=button
  return {button,root:{append(node){assert.equal(node,button)}},document:{createElement:()=>button}}
}
function setup(t,{seed=7,blocked=()=>false,...options}={}){
  const {button,root,document}=page(),old=Object.getOwnPropertyDescriptor(globalThis,'document')
  globalThis.document=document
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  const sent=[],state={time:1000,on:true,busy:false,hold:false,tally:{kills:0,razed:0,age:1}}
  const pill=tauntPill({root,send:id=>sent.push(id),allowed:()=>state.on,blocked:()=>blocked(),
    random:dice(seed),now:()=>state.time,...options})
  // Ten updates a second, like the match itself.
  const play=(seconds,until=()=>false)=>{
    for(let i=0;i<seconds*10;i++){
      state.time+=100
      pill.update({busy:state.busy,hold:state.hold,tally:()=>state.tally})
      if(until())return (i+1)/10
    }
    return seconds
  }
  const appear=(seconds=200)=>play(seconds,()=>!button.hidden),leave=(seconds=20)=>play(seconds,()=>button.hidden)
  return {button,pill,sent,state,play,appear,leave,id:()=>Number(button.b.textContent)}
}

test('it draws mostly from 100 and up, favors 112 and never calls out field orders',()=>{
  const random=dice(3),count={}
  for(let i=0;i<20000;i++){
    const id=pickTaunt({random})
    assert.ok(isTaunt(id))
    count[id]=(count[id]||0)+1
  }
  const share=test=>Object.entries(count).reduce((n,[id,c])=>n+(test(Number(id))?c:0),0)/20000
  assert.ok(share(id=>id>=105)>.93)
  assert.equal(share(id=>id>=43&&id<=104),0)
  const [first,second]=Object.entries(count).sort((a,b)=>b[1]-a[1])
  assert.equal(first[0],'112')
  assert.ok(first[1]>2*second[1]&&share(id=>id===112)<.2)
  assert.equal(Object.keys(count).filter(id=>id>=105).length,44,'every high call gets a turn')
  const turns=options=>Array.from({length:6000},()=>pickTaunt({random,...options}))
  assert.ok(turns({clan:'husky'}).filter(id=>id===143||id===144).length>2*turns({clan:'burd'}).filter(id=>id===143||id===144).length)
  assert.ok(turns({mood:'won'}).filter(id=>id===126).length>turns({}).filter(id=>id===126).length)
  assert.ok(!turns({recent:[112,105,111]}).some(id=>[112,105,111].includes(id)))
})

test('the button shows a few whole words of the call',()=>{
  assert.equal(glimpse(TAUNTS[112]),'You know the tutorial is free…')
  assert.equal(glimpse(TAUNTS[115]),TAUNTS[115])
  for(const text of Object.values(TAUNTS)){
    const short=glimpse(text)
    assert.ok(short.length<=31&&/\S/.test(short))
    if(short===text)continue
    const words=short.slice(0,-1)
    assert.ok(text.startsWith(words)&&!/[\s,.!?]$/.test(words)&&!/[\p{L}\p{N}’]/u.test(text[words.length]),short)
  }
})

test('the first one comes within 45 to 90 seconds, stays about nine and returns every 40 to 110',t=>{
  for(let seed=1;seed<=12;seed++){
    const {button,appear,leave,play,id}=setup(t,{seed})
    assert.ok(button.hidden)
    const first=appear()
    assert.ok(first>=45&&first<=90.2,'first after '+first)
    assert.equal(button.attributes['aria-label'],'Taunt everyone with '+id()+'. '+TAUNTS[id()])
    play(8.9)
    assert.ok(!button.hidden&&!button.classes.has('leaving'))
    play(.2)
    assert.ok(button.classes.has('leaving'))
    play(.6)
    assert.ok(button.hidden&&!button.classes.has('leaving'))
    const seen=[id()]
    for(let i=0;i<9;i++){
      const wait=appear()
      assert.ok(wait>=39&&wait<=110.2,'again after '+wait)
      assert.ok(!seen.includes(id()),'repeated '+id())
      seen.push(id())
      leave()
    }
  }
})

test('one tap sends one call, but not a tap that was already on its way to the map',t=>{
  const {button,sent,state,appear,play,id}=setup(t)
  appear()
  const call=id()
  button.onclick()
  assert.deepEqual(sent,[])
  assert.ok(!button.hidden)
  play(.4)
  button.onclick();button.onclick()
  assert.deepEqual(sent,[call])
  assert.ok(button.hidden)
  assert.ok(appear()>=39)
  play(9.1)
  button.onclick()
  assert.deepEqual(sent,[call],'too late once it is fading')
  state.on=false
  play(.1)
  assert.ok(button.hidden)
})

test('it keeps away while the player is busy and comes back once things are calm',t=>{
  const {button,state,appear,play,id}=setup(t)
  state.busy=true
  play(300)
  assert.ok(button.hidden)
  state.busy=false
  assert.ok(appear()<=4.2)
  const call=id()
  // Selecting troops a second later puts it away before anyone could read it.
  play(1)
  state.busy=true
  play(.1)
  assert.ok(button.hidden)
  state.busy=false
  assert.ok(appear()>=4.8)
  assert.equal(id(),call)
  play(5)
  state.busy=true
  play(.1)
  state.busy=false
  assert.ok(appear()>=39)
  assert.notEqual(id(),call)
})

test('a finger on the map delays it without chasing it off',t=>{
  const {button,state,appear,play}=setup(t)
  state.hold=true
  play(150)
  assert.ok(button.hidden)
  state.hold=false
  appear(5)
  assert.ok(!button.hidden)
  state.hold=true
  play(3)
  assert.ok(!button.hidden)
})

test('it never sits on top of another control',t=>{
  let crowded=true,looks=0
  const {button,play,appear}=setup(t,{blocked:()=>{looks++;return crowded}})
  play(150)
  assert.ok(button.hidden)
  assert.ok(looks>0&&looks<60,'measured '+looks+' times')
  crowded=false
  appear(6)
  assert.ok(!button.hidden)
  looks=0
  play(4)
  assert.ok(looks>=6&&looks<=8,'measured '+looks+' times')
  crowded=true
  play(.6)
  assert.ok(button.hidden)
})

test('time spent in menus or in a background tab does not count',t=>{
  const {button,state,pill}=setup(t)
  for(let i=0;i<20;i++){state.time+=60_000;pill.update({})}
  assert.ok(button.hidden)
})

test('something worth crowing about can bring it forward, never right after the last one',t=>{
  const waits={calm:[],cheer:[]}
  for(let seed=1;seed<=40;seed++)for(const kind of ['calm','cheer']){
    const {button,state,appear,leave,play}=setup(t,{seed})
    appear();leave()
    play(10)
    if(kind==='cheer')state.tally={...state.tally,razed:1}
    play(15)
    assert.ok(button.hidden,'too soon')
    play(3)
    if(kind==='cheer')state.tally={...state.tally,kills:9}
    waits[kind].push(28+appear())
  }
  const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
  assert.ok(mean(waits.cheer)<mean(waits.calm)-15,mean(waits.cheer)+' against '+mean(waits.calm))
  assert.ok(waits.cheer.some(wait=>wait>50),'not every time')
})
