// What a phone remembers about its player: who is greeted with the tutorial,
// and which control has already been explained in a real match.
import {test} from 'node:test'
import assert from 'node:assert/strict'

const storage=new Map()
let broken=false
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem(k){if(broken)throw Error('blocked');return storage.get(k)??null},
  setItem(k,v){if(broken)throw Error('blocked');storage.set(k,String(v))}}})
// Just enough of a page for the start menu.
function element(){
  const e={dataset:{},style:{},attributes:{},hidden:false,innerHTML:'',textContent:'',focused:0,
    classList:{add(){},remove(){},toggle(){},contains:()=>false},
    setAttribute(k,v){e.attributes[k]=v},getAttribute:k=>e.attributes[k]??null,focus(){e.focused++},
    closest:()=>null,querySelector:()=>null,append(){},addEventListener(){},contains:()=>false,
    querySelectorAll:()=>[...e.innerHTML.matchAll(/<button data-front="([\w-]+)"([^>]*)>(.*?)<\/button>/gs)].map(([,id,extra,html])=>
      Object.assign(rows[id]??=element(),{innerHTML:html,extra,dataset:{front:id}}))}
  return e
}
const page=new Map()
let rows={}
globalThis.document={addEventListener(){},activeElement:null,createElement:element,querySelectorAll:()=>[],
  querySelector:s=>{if(!page.has(s))page.set(s,element());return page.get(s)}}
globalThis.matchMedia=()=>({matches:false})
const {newcomer,markPlayed,markLesson,markHint,seenHints}=await import('../public/game/first-visit.js')
const {createHints,firstHints,reading,glance}=await import('../public/game/first-hints.js')
const {frontMenu}=await import('../public/game/front-menu.js')

test('only a phone without any history is new, and it stays friendly without storage',()=>{
  storage.clear()
  assert.equal(newcomer(),true)
  for(const [key,value] of [['aom.touchIntro','seen'],['aom.browser.reports.v1','[{}]'],['aom.tutorial','skipped']]){
    storage.clear();storage.set(key,value)
    assert.equal(newcomer(),false,key)
  }
  // Picking a clan or a name is not a match yet.
  storage.clear();storage.set('aom.clan','burd');storage.set('aom.sound','0')
  assert.equal(newcomer(),true)
  markPlayed()
  assert.equal(newcomer(),false)
  broken=true
  assert.equal(newcomer(),true);markPlayed();markLesson('done');assert.equal(seenHints().size,0)
  broken=false
})

test('finishing the tutorial also covers its hints, skipping it does not',()=>{
  storage.clear()
  markLesson('skipped')
  assert.equal(storage.get('aom.tutorial'),'skipped');assert.equal(seenHints().size,0)
  markLesson('done')
  assert.equal(storage.get('aom.tutorial'),'done')
  assert.ok(seenHints().has('select')&&seenHints().has('wall')&&!seenHints().has('queue'))
  markLesson('skipped')
  assert.equal(storage.get('aom.tutorial'),'done','a replay does not undo it')
  // Nothing else on the phone is touched.
  assert.deepEqual([...storage.keys()].sort(),['aom.hints','aom.tutorial'])
  for(const id of seenHints())assert.ok(firstHints.some(h=>h.id===id),id)
})

// Ten updates a second, like a match.
function match(known=[]){
  const learned=[],s={now:0,busy:false,units:0,selected:false,aiming:false,placing:false,walling:false,queued:false,idleTown:false,
    soldiers:0,orders:0,released:0,stops:0,built:0,walls:0,trained:0,moved:false,marshal:false}
  const hints=createHints({known:new Set(known),learn:id=>learned.push(id)})
  let shown=null
  const run=ms=>{for(let i=0;i<ms/100;i++){s.now+=100;shown=hints.update(s)}return shown?.id}
  return {s,run,learned,hints,get shown(){return shown?.id}}
}
test('a hint waits for its moment, shows once and never comes back',()=>{
  const m=match()
  assert.equal(m.run(1500),undefined)
  assert.equal(m.run(600),'look')
  assert.equal(m.run(reading+200),undefined)
  assert.deepEqual(m.learned,['look'])
  assert.equal(m.run(20000),undefined)
  Object.assign(m.s,{units:1,selected:true})
  assert.equal(m.run(600),undefined)
  assert.equal(m.run(500),'select')
  // Selecting something else and coming back later does not repeat it.
  m.run(glance);Object.assign(m.s,{units:0,selected:false});m.run(300)
  Object.assign(m.s,{units:1,selected:true})
  assert.equal(m.run(5000),undefined)
  assert.deepEqual(m.learned,['look','select'])
})

test('somebody who already does it is never told',()=>{
  const m=match()
  m.s.moved=true
  Object.assign(m.s,{units:1,selected:true});m.run(500)
  Object.assign(m.s,{orders:1,units:0,selected:false,released:1});m.run(500)
  Object.assign(m.s,{units:2,selected:true})
  assert.equal(m.run(8000),undefined)
  m.s.placing=m.s.aiming=true;m.run(100);m.s.built=1;m.s.placing=false
  m.s.walling=true;m.run(100);m.s.walls=1
  assert.equal(m.run(4000),undefined)
  assert.deepEqual(m.learned.sort(),['build','look','select','wall'])
})

test('one at a time: the thing in hand comes before general advice',()=>{
  const m=match()
  m.run(2500);assert.equal(m.shown,'look')
  Object.assign(m.s,{units:1,selected:true});m.run(1200);assert.equal(m.shown,'select')
  Object.assign(m.s,{queued:true});m.run(300);assert.equal(m.shown,'queue')
  Object.assign(m.s,{queued:false,aiming:true,walling:true});m.run(400);assert.equal(m.shown,'wall')
  // Too short to have been read, so it may try again another time.
  assert.ok(!m.learned.includes('queue'))
})

test('it never talks over a notice, a menu, the assistant or a taunt',()=>{
  const m=match()
  m.s.busy=true
  assert.equal(m.run(9000),undefined)
  m.s.busy=false
  assert.equal(m.run(100),'look')
  m.run(1000);m.s.busy=true
  assert.equal(m.run(100),undefined)
  m.run(20000);m.s.busy=false
  // Time behind a menu is not reading time.
  assert.equal(m.run(100),'look')
  assert.equal(m.run(reading-1500),'look')
  assert.equal(m.run(1500),undefined)
  assert.deepEqual(m.learned,['look'])
})

test('Queue is explained until it has been used, and the army once there is one',()=>{
  const m=match(['look','select'])
  m.s.queued=true;m.run(500);assert.equal(m.shown,'queue')
  m.s.stops=2;m.run(500);assert.equal(m.shown,'queue')
  m.s.queued=false;assert.equal(m.run(100),undefined);assert.ok(m.learned.includes('queue'))
  m.s.soldiers=4;assert.equal(m.run(4000),undefined)
  m.s.soldiers=5;assert.equal(m.run(1800),'army')
  m.s.marshal=true;assert.equal(m.run(100),undefined)
  m.s.idleTown=true;assert.equal(m.run(8000),undefined);assert.equal(m.run(1500),'town')
  m.s.trained=1;assert.equal(m.run(100),undefined)
  assert.equal(match(firstHints.map(h=>h.id)).hints.left(),0)
  for(const {text} of firstHints)assert.ok(text.split(/\s+/).length<=11,text)
})

function menu(options){
  rows={};page.clear()
  const chosen=[]
  frontMenu({page:'home',current:'mooks',setup:id=>chosen.push(id),...options})
  const nav=page.get('.front-nav'),list=()=>[...nav.innerHTML.matchAll(/data-front="([\w-]+)"/g)].map(m=>m[1])
  return {list,chosen,nav,tap:id=>rows[id].onclick(),html:()=>nav.innerHTML}
}
test('the start menu greets a new phone with the tutorial, on top and easy to pass by',()=>{
  const m=menu({touch:true,fresh:true})
  assert.deepEqual(m.list(),['tutorial','solo','multi','learn','history','settings'])
  assert.match(m.html(),/New here\?.*Learn the basics · 2 min/s)
  assert.equal(rows.tutorial.focused,1)
  m.tap('tutorial');assert.deepEqual(m.chosen,['tutorial'])
  m.tap('multi');assert.deepEqual(m.list(),['team','host','join','back'])
})
test('afterwards it lives under Learn, and a computer keeps its own menu',()=>{
  const m=menu({touch:true,fresh:false})
  assert.deepEqual(m.list(),['solo','multi','learn','history','settings'])
  m.tap('learn')
  assert.deepEqual(m.list(),['tutorial','guide','back'])
  m.tap('tutorial');assert.deepEqual(m.chosen,['tutorial'])
  const desk=menu({fresh:false})
  assert.deepEqual(desk.list(),['solo','multi','learn','history','settings'])
  assert.doesNotMatch(desk.html(),/tutorial/i)
})
