import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createWorld} from '../public/game/world.js'
import {createAftermath} from '../public/game/aftermath.js'
import {createGame,command,place,tick} from '../public/game/sim.js'
import {installMuster} from '../public/game/muster.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.window={devicePixelRatio:1}
installMuster(await loadImage(readFileSync(new URL('../public/muster.webp',import.meta.url))))

const players=[{faction:'mooks'},{faction:'burd'}]
const someone=(id,type='spear',more={})=>({id,p:1,type,faction:'burd',x:40.5,y:40.5,hp:0,maxHp:90,progress:1,hurt:10,hit:-100,queue:[],...more})
const match=()=>({tick:9,ids:{},players:[{dead:false},{dead:false}]})
const before=(...list)=>({tick:9,objects:list.map(([e,level=2])=>({e,level}))})
const watch=(g,after,...list)=>{after.observe(g,null,[]);g.tick=10;after.observe(g,before(...list),[],()=>'#183b78',()=>()=>{})}

test('only what was really destroyed falls, and only where this seat could see it',()=>{
  const after=createAftermath()
  watch(match(),after,
    [someone(1)],[someone(2,'house')],[someone(3,'wood',{p:-1})],
    // Entered a building, cancelled by its owner, unseen, and still alive.
    [someone(4,'worker',{hp:50})],[someone(5,'worker',{sheltered:7})],[someone(6,'barracks',{hurt:-100})],
    [someone(7,'spear'),1],[someone(8,'spear',{hp:12})],
    // A mine that ran dry and a farm leave no wreck.
    [someone(9,'gold',{p:-1})],[someone(10,'farm')])
  assert.deepEqual(after.counts(),{bodies:1,wrecks:1,trunks:1})
})

test('a slaughter stays within the budget and a new match starts clean',()=>{
  for(const [handheld,most] of [[true,34],[false,64]]){
    const after=createAftermath(handheld),g=match()
    watch(g,after,...Array.from({length:200},(_,i)=>[someone(i+1)]),...Array.from({length:40},(_,i)=>[someone(i+300,'house')]))
    assert.equal(after.counts().bodies,most)
    assert.equal(after.counts().wrecks,14)
    after.observe(match(),null,[])
    assert.deepEqual(after.counts(),{bodies:0,wrecks:0,trunks:0})
  }
})

function staged(){
  const g=createGame({seed:4,map:'valley',players})
  g.entities=g.entities.filter(e=>e.type==='keep')
  g.ids=Object.fromEntries(g.entities.map(e=>[e.id,e]))
  const mine=[],theirs=[]
  for(let i=0;i<8;i++){
    mine.push(place(g,'spear',0,38+i*.6,41).id)
    theirs.push(place(g,'archer',1,38+i*.6,39.5).id)
  }
  const hut=place(g,'house',1,42.5,36.5)
  hut.hp=60
  command(g,0,{kind:'attackMove',ids:mine,x:42,y:37})
  command(g,1,{kind:'attackMove',ids:theirs,x:40,y:42})
  return {g,hut}
}
const view=()=>{
  const canvas=Object.assign(createCanvas(640,480),{clientWidth:640,clientHeight:480})
  const world=createWorld(canvas,Object.assign(createCanvas(144,98),{clientWidth:144,clientHeight:98}))
  return Object.assign(world,{pixels:(x,y,w,h)=>canvas.getContext('2d').getImageData(x,y,w,h).data})
}

test('watching a battle never changes how it turns out',()=>{
  const seen=staged().g,unseen=staged().g,world=view()
  Object.assign(world.camera,{x:41,y:39,zoom:1})
  for(let i=0;i<260;i++){
    tick(seen);tick(unseen)
    for(const alpha of [0,.5])world.draw(seen,0,{selected:[],alpha})
  }
  assert.ok(seen.entities.length<17,'somebody died')
  assert.equal(JSON.stringify(seen),JSON.stringify(unseen))
})

test('a razed house leaves rubble that clears with time, or at once for a new foundation',()=>{
  for(const rebuilt of [false,true]){
    const {g,hut}=staged(),world=view()
    g.entities=g.entities.filter(e=>e===hut)
    g.ids={[hut.id]:hut}
    for(const mask of g.masks)mask.fill(2)
    Object.assign(world.camera,{x:hut.x,y:hut.y,zoom:1.4})
    const shot=()=>{
      for(let i=0;i<9;i++)world.draw(g,0,{selected:[],alpha:0})
      return world.pixels(250,170,140,120)
    }
    const changed=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>24)n++;return n}
    const wait=n=>{for(let i=0;i<n;i++){g.tick++;world.draw(g,0,{selected:[],alpha:0})}}
    shot()
    hut.hp=0;hut.hurt=g.tick+1
    g.tick++;g.entities=[];delete g.ids[hut.id]
    shot();wait(100)
    const rubble=shot()
    if(rebuilt){
      const site=place(g,'farm',0,hut.x,hut.y);site.progress=.1
      wait(1);g.entities=[];delete g.ids[site.id];wait(34)
    }else wait(110)
    const cleared=shot();wait(5)
    assert.ok(changed(rubble,cleared)>400,'rubble lay there')
    assert.equal(changed(cleared,shot()),0,'and nothing is left of it')
  }
})
