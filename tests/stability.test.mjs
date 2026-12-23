import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createWorld} from '../public/game/world.js'
import {createGame} from '../public/game/sim.js'
import {installMuster,paintMuster} from '../public/game/muster.js'
import {frames} from '../public/game/frames.js'
import {SIZE} from '../public/game/ground.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.window={devicePixelRatio:1}
installMuster(await loadImage(readFileSync(new URL('../public/muster.webp',import.meta.url))))

function display(w,h){
  return Object.assign(createCanvas(w,h),{clientWidth:w,clientHeight:h})
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} should equal ${b}`)

test('subpixel pan input accumulates while all foundations move by one shared device-pixel offset',()=>{
  const w=833,h=457
  const world=createWorld(display(w,h),display(130,90))
  for(const ratio of [1,1.25,1.5,2,3])for(const zoom of [.35,.812,1.122,2.6]){
    window.devicePixelRatio=ratio
    const rx=Math.round(w*Math.min(2,ratio))/w,ry=Math.round(h*Math.min(2,ratio))/h
    Object.assign(world.camera,{x:39.844,y:40.037,zoom})
    const at=()=>[world.screen(38.5,40.5),world.screen(40.5,41.5)]
    const [a,b]=at()
    for(let i=0;i<40;i++){
      Object.assign(world.camera,world.cameraPoint(w/2+.12,h/2-.13))
      const [c,d]=at()
      close(c.x-a.x,d.x-b.x);close(c.y-a.y,d.y-b.y)
      close((c.x-a.x)*rx,Math.round((c.x-a.x)*rx))
      close((c.y-a.y)*ry,Math.round((c.y-a.y)*ry))
      const picked=world.point(c.x,c.y)
      close(picked.x,38.5);close(picked.y,40.5)
    }
    const [c]=at()
    assert.ok(Math.abs(c.x-a.x+4.8)<=1/rx)
    assert.ok(Math.abs(c.y-a.y-5.2)<=1/ry)
  }
})

test('following uses the frame pose, scaffolds advance smoothly and completed walls stay still',()=>{
  const world=createWorld(display(640,360),display(144,98))
  const worker={id:1,type:'worker',x:25,y:25},site={id:2,type:'house',progress:.2,x:19.5,y:11.5}
  const g={tick:45,entities:[worker,site],ids:{1:worker,2:site}}
  world.interpolate(g,1)
  worker.x+=.24;site.progress=.32;g.tick++
  for(const alpha of [0,.25,.5,.75,1]) {
    const pose=world.interpolate(g,alpha)
    close(pose(worker).x,25+.24*alpha)
    close(pose(site).progress,.2+.12*alpha)
    assert.equal(pose(site).x,19.5);assert.equal(pose(site).y,11.5)
    assert.equal(site.progress,.32)
  }
  g.tick++;site.progress=1
  assert.equal(world.interpolate(g,0)(site),site)
  g.tick+=3;worker.x+=.6
  assert.equal(world.interpolate(g,0)(worker).x,worker.x)
  const c=createCanvas(200,200).getContext('2d')
  c.translate(100,150)
  function tower(progress,time) {
    c.clearRect(-100,-150,200,200)
    const e={...site,type:'tower',progress,hit:2,flip:time>1}
    assert.ok(paintMuster(c,e,'#183b78',time,false,time))
    return c.getImageData(70,129,60,27).data
  }
  // The advancing clip can change antialiasing by a few channel values.
  // A shifting diagonal across the foundation would change whole rows.
  const early=tower(.38,0),late=tower(.85,1)
  const difference=early.reduce((n,value,i)=>n+Math.abs(value-late[i]),0)
  assert.ok(difference/early.length<.1)
  assert.deepEqual(tower(1,0),tower(1,2.3))
})

test('the Town Center follows the same origin as the landscape and fades gradually at worker crossings',()=>{
  window.devicePixelRatio=1.25
  const canvas=display(681,387),ctx=canvas.getContext('2d')
  const world=createWorld(canvas,display(148,92))
  const g=createGame({seed:4,map:'valley',players:[{faction:'mooks'},{faction:'burd'}]})
  const keep=g.entities.find(e=>e.type==='keep'),worker=g.entities.find(e=>e.type==='worker')
  g.entities=[keep,worker];g.winner=0
  Object.assign(world.camera,{x:keep.x+.013,y:keep.y-.045,zoom:1.16})
  const blit=ctx.drawImage.bind(ctx)
  let floor,gate,opacity
  // The ground arrives as stored squares once the zoom settles. The Town
  // Center may be blitted from its half-size copy at this zoom.
  const sized=(image,k)=>image.width===Math.ceil(frames.keep[2]/k)&&image.height===Math.ceil(frames.keep[3]/k)
  ctx.drawImage=(image,...args)=>{
    if(image.width>3000)floor=ctx.getTransform()
    if(image.width===SIZE&&image.height===SIZE){
      floor=ctx.getTransform()
      assert.ok(floor.a===1&&floor.d===1)
      floor={e:args[0],f:args[1]}
    }
    if(sized(image,1)||sized(image,2)){
      gate=ctx.getTransform();opacity=ctx.globalAlpha
    }
    blit(image,...args)
  }
  const alphas=[]
  for(let offset=75;offset>=55;offset-=2){
    worker.x=keep.x+offset/66-22/34
    worker.y=keep.y-offset/66-22/34
    g.tick++;world.camera.x+=.009
    world.draw(g,0,{selected:[],alpha:1})
    assert.ok(gate&&floor)
    const pt=world.screen(keep.x,keep.y)
    assert.ok(Math.abs(gate.e-pt.x*canvas.width/canvas.clientWidth)<.001)
    assert.ok(Math.abs(gate.f-pt.y*canvas.height/canvas.clientHeight)<.001)
    assert.ok(Number.isInteger(floor.e)&&Number.isInteger(floor.f))
    assert.equal(world.hit(pt.x,pt.y-20),keep)
    alphas.push(opacity)
  }
  assert.equal(alphas[0],1)
  assert.ok(alphas.at(-1)<.55)
  for(let i=1;i<alphas.length;i++)assert.ok(Math.abs(alphas[i]-alphas[i-1])<.2)
})

test('masonry, timber walls and their gates stay joined during pans and in-tile drags',()=>{
  window.devicePixelRatio=1.25
  const canvas=display(511,381),ctx=canvas.getContext('2d')
  const world=createWorld(canvas,display(148,92))
  const g=createGame({seed:4,map:'valley',players:[{faction:'mooks'},{faction:'burd'}]})
  const anchor={x:40.5,y:40.5}
  g.masks[0].fill(2)
  g.players[0].age=2
  const sample=options=>{
    world.draw(g,0,{selected:[],alpha:.5,...options})
    const pt=world.screen(anchor.x,anchor.y)
    const x=Math.round(pt.x*canvas.width/canvas.clientWidth)
    const y=Math.round(pt.y*canvas.height/canvas.clientHeight)
    return ctx.getImageData(x-73,y-84,146,118).data
  }
  for(const [wall,gate,axis] of [['wall','stonegate','x'],['palisade','gate','y']]){
    Object.assign(world.camera,{...anchor,zoom:1.16})
    g.entities=[]
    sample() // Settle the zoom, so both previews sit on the stored ground.
    // Moving the mouse around the same destination square must not flip the preview.
    const drag=mouse=>sample({mouse,wallStart:anchor,build:wall})
    assert.deepEqual(drag({x:40.51,y:40.9}),drag({x:40.9,y:40.51}))
    g.entities=[-1,0,1].map(d=>({
      ...anchor,[axis]:anchor[axis]+d,p:0,id:9002+d,type:d?wall:gate,
      hp:100,maxHp:100,progress:1,faction:'mooks',queue:[]
    }))
    g.fences={}
    for(const e of g.entities){
      g.ids[e.id]=e
      g.fences[Math.floor(e.x)+80*Math.floor(e.y)]=e.id
    }
    const first=sample()
    const point=world.screen(anchor.x,anchor.y)
    assert.equal(world.hit(point.x,point.y-15).type,gate)
    for(let step=0;step<9;step++){
      world.camera.x+=.011
      world.camera.y+=.004
      g.tick++
      const next=sample()
      const error=first.reduce((a,v,i)=>a+Math.abs(v-next[i]),0)/first.length
      assert.ok(error<.3,wall+' wall changed by '+error+' channel values per pixel')
    }
  }
})

import {farmArt,paintFarms,plotIndex} from '../public/game/farms.js'

test('adjoining plots have a continuous outer fence, with open paths to their mill',()=>{
  const rails=new Set([5,6,7,8].map(farmArt))
  const plot=(id,x,y,type='farm',p=0)=>({e:{id,p,x,y,type,progress:1},x:33*(x-y),y:17*(x+y)})
  function fenceCount(scene) {
    let painted=0
    const ctx={drawImage(img){if(rails.has(img))painted++},fillRect(){}}
    paintFarms(ctx,scene,new Set(),null,1,()=>'#a3e635')
    return painted
  }
  const a=plot(1,10.5,10.5),b=plot(2,12.5,10.5)
  assert.equal(fenceCount([a]),4)
  assert.equal(fenceCount([a,b]),6)
  assert.equal(fenceCount([a,plot(2,12.5,10.5,'farm',1)]),8)
  const group=[]
  for(const x of [-2,0,2])for(const y of [-2,0,2]){
    group.push(plot(group.length,20.5+x,20.5+y,(x||y)?'farm':'mill'))
  }
  assert.equal(fenceCount(group),12)
  assert.equal(fenceCount(group.reverse()),12)
  assert.equal(plotIndex({...a.e,progress:0}),1)
  assert.equal(plotIndex({...a.e,progress:.6}),2)
  assert.ok([3,4].includes(plotIndex(a.e)))
})
