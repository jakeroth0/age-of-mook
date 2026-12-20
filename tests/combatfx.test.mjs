import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas, loadImage} from '@napi-rs/canvas'
import {readFileSync} from 'node:fs'
import {createGame, command, tick} from '../public/game/sim.js'
import {drawCombat, drawBoon} from '../public/game/combatfx.js'
import {installQuakehorn,jaws} from '../public/game/quake-art.js'
import {installMuster,paintMuster,frameFor} from '../public/game/muster.js'
import {drawEffect,drawSprite,spriteSize} from '../public/game/sprites.js'

// The desktop client and offline archive both run on Canvas 2D.
globalThis.document={createElement:()=>createCanvas(1,1)}
const base={eType:'siege', type:'stone', sourceId:7, targetId:21,
  tick:172, flight:4, duration:16, radius:2.1}
function render(age,fx={},from=true,to=true,sparse=false){
  const c=createCanvas(352,200).getContext('2d')
  c.translate(72,140)
  drawCombat(c,Object.freeze({...base,...fx}),age,148,4,12,from,to,sparse)
  assert.equal(c.globalAlpha,1)
  const sample=(x,y,w,h)=>{
    const a=c.getImageData(x,y,w,h).data
    let n=0
    for(let i=3;i<a.length;i+=4)if(a[i]>12)n++
    return n
  }
  return {
    all:sample(0,0,352,200),
    launch:sample(0,22,110,146),
    sky:sample(124,40,52,56),
    hit:sample(182,91,90,85),
    pixels:()=>c.canvas.toBuffer('image/png')
  }
}

test('real combat records launch and impact without deferring damage or consuming RNG',()=>{
  const g=createGame({seed:114,map:'valley',players:[{faction:'burd'},{faction:'husky'}]})
  const [blue,pink]=g.entities.filter(e=>e.type==='scout')
  Object.assign(blue,{x:39.5,y:40.5,stun:3})
  Object.assign(pink,{x:40.5,y:40.5,stun:80})
  tick(g); tick(g); tick(g)
  const before=pink.hp
  assert.equal(command(g,0,{kind:'target',ids:[blue.id],target:pink.id}),undefined)
  tick(g)
  const fx=g.fx.find(f=>f.sourceId===blue.id)
  assert.equal(fx.eType,'scout')
  assert.equal(fx.targetId,pink.id)
  assert.equal(fx.targetType,'scout')
  assert.equal(blue.hit,fx.tick)
  assert.ok(pink.hp<before)
  const previous=structuredClone(g.fx),rng=g.rng
  render(.7,fx);render(1.6,fx)
  assert.deepEqual(g.fx,previous)
  assert.equal(g.rng,rng)
  for(let n=0;n<fx.duration;n++)tick(g)
  assert.equal(g.fx.includes(fx),false)
})

test('artillery leaves its muzzle, follows an arc, hits, smolders and then disappears',()=>{
  assert.ok(render(.2).launch>100)
  assert.ok(render(2).sky>15)
  assert.equal(render(2).hit,0)
  assert.ok(render(4.6).hit>300)
  assert.ok(render(11).hit>100)
  assert.equal(render(16).all,0)
  assert.equal(render(-.01).all,0)
  assert.deepEqual(render(6.45).pixels(),render(6.45).pixels())
})

test('Quakehorn shares its menu silhouette with the field and holds its jaw open during faultfire',async()=>{
  installQuakehorn(await loadImage(readFileSync(new URL('../public/quake.webp',import.meta.url))))
  const unit={type:'siege',variant:'behemoth',faction:'josh',id:1,hit:10,hp:500,maxHp:500}
  const menu={type:'behemoth',faction:'josh',id:1,hit:-100}
  assert.deepEqual(spriteSize(unit),spriteSize(menu))
  assert.ok(spriteSize(unit).height>2*spriteSize({type:'spear'}).height)
  const pose=(age,actor=unit,moving=false)=>{
    const c=createCanvas(180,125).getContext('2d')
    c.translate(90,100)
    drawSprite(c,actor,'#974be3',0,moving,age+10)
    return c.canvas.toBuffer('image/png')
  }
  assert.deepEqual(pose(-1),pose(-1,menu))
  assert.notDeepEqual(pose(-1),pose(-1,unit,true))
  assert.notDeepEqual(pose(-1),pose(-1,{...unit,hp:200}))
  assert.notDeepEqual(pose(3),pose(3,{...unit,flip:true}))
  assert.deepEqual(pose(3),pose(3.6))
  assert.notDeepEqual(pose(3),pose(4))
  const shot={type:'faultfire'}
  assert.equal(render(1.4,shot).hit,0)
  assert.ok(render(3.3,shot).sky>10)
  assert.ok(render(4.5,shot).hit>300)
  assert.ok(render(11,shot).hit>100)
  assert.equal(render(16,shot).all,0)
  assert.equal(render(3.4,shot,false,true).all,0)
  assert.equal(render(4.4,shot,true,false).all,0)
  assert.deepEqual(render(7,shot).pixels(),render(7,shot).pixels())
})

test('faultfire starts at the open jaw and widens on either side, even in large battles',()=>{
  const [x,y]=jaws[3],z=12
  for(const sign of [-1,1])for(const sparse of [false,true]){
    const c=createCanvas(520,200).getContext('2d')
    c.translate(260,120)
    drawCombat(c,{...base,type:'faultfire'},4.5,sign*220,y+z,z,true,true,sparse)
    const opacity=(u,v)=>c.getImageData(260+sign*u,120+v,1,1).data[3]
    assert.ok(opacity(x,y)>192)
    assert.equal(opacity(-x,y),0)
    // Compare cross-sections of the plume before the impact particles.
    const section=u=>{
      const data=c.getImageData(260+sign*u-5,120+y-32,10,64).data
      let area=0
      for(let i=3;i<data.length;i+=4)if(data[i]>80)area++
      return area
    }
    const throat=section(x+20)
    assert.ok(throat>25)
    assert.ok(section(x+115)>1.5*throat)
  }
})

test('an endpoint in fog never reveals a shot path or the concealed position',()=>{
  for(const [from,to] of [[false,false],[false,true],[true,false]]){
    assert.equal(render(.1,{},from,to).all,0)
    assert.equal(render(2,{},from,to).all,0)
  }
  assert.equal(render(5,{},true,false).all,0)
  const incoming=render(7,{},false,true)
  assert.equal(incoming.launch,0)
  assert.ok(incoming.hit>0)
})

test('the seven clans retain readable ammunition, and each melee class has a distinct stroke',()=>{
  const shots=new Set()
  for(const type of ['bagel','cookie','stone','boulder','peanut','crag','golf','note','disc','pulse','arrow','round']){
    const eType=['note','disc','pulse','arrow','round'].includes(type)?'archer':'siege'
    const frame=render(2,{type,eType},true,true,true)
    assert.ok(frame.all>0,type)
    shots.add(frame.pixels().toString('base64'))
  }
  assert.equal(shots.size,12)
  const melee=new Set()
  for(const eType of ['scout','rider','worker','spear']){
    const frame=render(.7,{type:'hit',eType,flight:.9,duration:5})
    assert.ok(frame.all>0,eType)
    melee.add(frame.pixels().toString('base64'))
  }
  assert.equal(melee.size,4)
  assert.ok(render(.75,{type:'rope',eType:'spear',flight:.9,duration:5}).all>0)
})

test('Fore! marks the tuned area in player colors and replays its volley deterministically',()=>{
  const frame=(progress,radius=5.5,color='#dc3545')=>{
    const c=createCanvas(600,400).getContext('2d')
    c.translate(300,235)
    drawEffect(c,Object.freeze({type:'davis',radius}),color,progress)
    assert.equal(c.globalAlpha,1)
    return {
      edge:c.getImageData(555,235,1,1).data[3],
      pixels:Buffer.from(c.getImageData(0,0,600,400).data)
    }
  }
  const first=frame(.4)
  assert.ok(first.edge>0)
  assert.equal(frame(.4,3).edge,0)
  assert.ok(first.pixels.equals(frame(.4).pixels))
  assert.ok(!first.pixels.equals(frame(.4,5.5,'#183b78').pixels))
  assert.ok(!first.pixels.equals(frame(.5).pixels))
  assert.ok(!frame(1).pixels.some(Boolean))
})

test('relic and healing cues are temporary, independent of attacks and distinct',()=>{
  const paint=e=>{
    const c=createCanvas(82,82).getContext('2d')
    c.translate(41,70)
    drawBoon(c,{id:7,...e},16,28)
    return c.canvas.toBuffer('image/png')
  }
  const empty=paint({}),recent=paint({healedTick:11}),relic=paint({ceremonyTick:11})
  assert.notDeepEqual(recent,empty)
  assert.notDeepEqual(relic,empty)
  assert.notDeepEqual(recent,relic)
  assert.deepEqual(paint({healedTick:6}),empty)
})

test('real atlas units change pose at release and recovery and the roster paints their attacks',async()=>{
  const sheet=await loadImage(readFileSync(new URL('../public/muster.webp',import.meta.url)))
  installMuster(sheet)
  for(const [type,shot] of [['spear','hit'],['archer','arrow'],['scout','hit'],['rider','hit'],['worker','hit'],['siege','bagel']]){
    const e={id:12,faction:'mooks',age:3,type,hit:10,hp:100,maxHp:100,progress:1}
    const c=createCanvas(340,200).getContext('2d')
    c.translate(85,143);c.scale(2,2)
    const paint=tick=>{
      c.clearRect(-42,-71,170,100)
      assert.equal(paintMuster(c,e,'#a3e635',0,false,tick),true)
      return c.canvas.toBuffer('image/png')
    }
    const rest=paint(9.5),release=paint(10.7),recover=paint(12.7)
    if(type!=='siege'){
      assert.notEqual(frameFor(e,3),frameFor(e,4),type)
      assert.notDeepEqual(rest,release,type)
      assert.notDeepEqual(release,recover,type)
    }
    assert.deepEqual(paint(15.1),rest)
    drawEffect(c,{eType:type,type:shot},'#a3e635',.14,62,0)
    assert.notDeepEqual(c.canvas.toBuffer('image/png'),rest,type)
  }
})
