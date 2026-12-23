import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../public/game/sim.js'
import {landIds} from '../public/game/lands.js'
import {isometric,X,Y} from '../public/game/camera.js'
import {crags,SHEET} from '../public/game/crag-frames.js'
import {chartColor,createRelief,installCrags} from '../public/game/relief.js'
import {thicket} from '../public/game/thicket.js'
import {battleReport,readReports,saveReport,timeline} from '../public/game/results-data.js'

const N=80
// Enough of a page to paint on. It keeps no pixels, only a list of the pictures.
let canvases=0
function brush(canvas){
  const pictures=[],shapes=[]
  const own={canvas,pictures,shapes,drawImage:(...a)=>pictures.push(a),fill:()=>shapes.push('fill'),
    measureText:()=>({width:60}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)})}
  return new Proxy(own,{get:(o,k)=>k in o?o[k]:/Gradient$/.test(k)?()=>({addColorStop(){}}):()=>{}})
}
function element(){
  const e={width:300,height:150,innerHTML:'',dataset:{},style:{},isConnected:true,
    classList:{add(){},remove(){},toggle(){}},addEventListener(){},setAttribute(k,v){e[k]=v},
    showModal(){},close(){},focus(){},append(){},getContext:()=>e.brush??=brush(e),
    querySelector:()=>element(),
    querySelectorAll:s=>s!=='[data-jump]'?[]:e.jumps=[...e.innerHTML.matchAll(/data-jump="(\d+)">([^<]+)</g)]
      .map(([,jump,name])=>({name,dataset:{jump}}))}
  return e
}
const parts={}
globalThis.document={hidden:false,addEventListener(){},querySelector:s=>parts[s]??=element(),querySelectorAll:()=>[],
  createElement:()=>{canvases++;return element()}}
const {fieldGuide,finds,previewMap}=await import('../public/game/atlas.js')

const land=(map,n=2,seed=1972)=>createGame({map,seed,format:n===4?'2v2':n===6?'3v3':'ffa',
  players:Array.from({length:n},(_,i)=>({name:'P'+i,faction:['mooks','burd','mooch','salmon','husky','josh'][i]}))})
const solid=t=>t==='cliff'||t==='forest'
// Room for the whole map, however far it is turned.
const field=[-4000,-3000,4000,3000]
// Every picture with its set, the middle of its foot and the tile under it.
installCrags({width:SHEET[0],height:SHEET[1]})
const sets=[...Object.values(crags),...thicket.kinds]
function painted(relief,view,mask=null,scale=2){
  const c=brush()
  relief.paint(c,view,...field,mask,scale)
  // The shade under the rim of a forest is one picture too, and belongs to no set.
  return c.pictures.filter(p=>p.length===9).map(([,,,sw,,x,y,w])=>{
    const set=sets.find(s=>s.w*2===sw),k=w/set.w,foot={x:x+w/2,y:y+set.h*k}
    const p=view.inverse(foot.x/X,foot.y/Y)
    return {set,foot,tile:Math.floor(p.x)+N*Math.floor(p.y)}
  })
}

test('every land closes its outline with pictures at any angle, and older maps have none',()=>{
  for(const map of landIds)for(const n of [2,4,6]){
    const g=land(map,n),relief=createRelief(g)
    for(const angle of n===2?[0,.8,2.5]:[0]){
      const list=painted(relief,isometric(angle)),feet=new Set(list.map(p=>p.tile))
      assert.equal(feet.size,list.length,map+' paints one picture per tile')
      for(const tile of feet)assert.ok(solid(g.tiles[tile]),map+' puts scenery on open ground')
      for(let i=0;i<N*N;i++){
        if(!solid(g.tiles[i])||feet.has(i))continue
        const x=i%N,y=(i-x)/N
        for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
          const inside=x+dx>=0&&y+dy>=0&&x+dx<N&&y+dy<N
          assert.ok(inside&&solid(g.tiles[i+dx+N*dy]),map+' has a gap in its rim')
        }
      }
    }
  }
  for(const map of ['campus','pond','woods','valley','river','isles'])assert.equal(createRelief(land(map)),null,map)
})

test('nothing taller than a boulder or a bush covers ground somebody can stand on',()=>{
  for(const map of landIds)for(const angle of [0,1.9]){
    const g=land(map),view=isometric(angle)
    let tall=0
    for(const {set,tile} of painted(createRelief(g),view)){
      if(set===crags.low||set===thicket.kinds[0])continue
      tall++
      const x=tile%N+.5,y=Math.floor(tile/N)+.5
      for(let up=8.5;up<=set.h-13;up+=8.5){
        const p=view.inverse(view.sx(x,y)/X,(view.sy(x,y)-up)/Y)
        if(p.x<0||p.y<0||p.x>=N||p.y>=N)break
        assert.ok(solid(g.tiles[Math.floor(p.x)+N*Math.floor(p.y)]),map+' hides open ground')
      }
    }
    assert.ok(tall>30,map+' rises above the field')
  }
})

test('scenery stays hidden until it is explored, on the field and on the minimap',()=>{
  const g=land('gorge'),relief=createRelief(g),view=isometric(),mask=new Uint8Array(N*N),c=brush()
  relief.paint(c,view,...field,mask,2)
  relief.outline(c,view,mask)
  assert.equal(c.pictures.length,0)
  for(let i=0;i<N*N;i++)if(i%N<40)mask[i]=1+i%2
  const list=painted(relief,view,mask)
  assert.ok(list.length>50&&list.length<painted(relief,view).length)
  for(const {tile} of list)assert.ok(mask[tile])
  for(const [i,type] of g.tiles.entries())assert.equal(!!chartColor(g,i),solid(type))
})

test('pictures are made once and then used again',()=>{
  const relief=createRelief(land('deepwood')),view=isometric()
  for(const scale of [2,1,.4])relief.paint(brush(),view,...field,null,scale)
  const before=canvases
  for(const angle of [0,.6,0])for(const scale of [2,1,.4])relief.paint(brush(),isometric(angle),...field,null,scale)
  assert.equal(canvases,before)
  assert.equal(thicket.sheet(0),thicket.sheet(0))
})

test('a square of the landscape only paints what reaches into it',()=>{
  const relief=createRelief(land('deepwood')),view=isometric(),all=painted(relief,view).length
  const c=brush()
  relief.paint(c,view,0,1200,256,1456,null,2)
  assert.ok(c.pictures.length>10&&c.pictures.length<all/8,c.pictures.length+' of '+all)
})

test('every map can be drawn small, without a page around it',()=>{
  for(const map of [...landIds,'campus','pond','woods','valley','river','isles']){
    const canvas=element()
    previewMap(canvas,map)
    assert.equal(canvas.getContext('2d').pictures.length>0,landIds.includes(map),map)
  }
})

test('the field map marks the gold and deer a player has found, one mark for each spot',()=>{
  const g=land('ranges'),mask=g.masks[0],home=g.starts[0],jumps=[]
  const names=()=>{
    fieldGuide(g,0,{x:home.x,y:home.y},(x,y)=>jumps.push({x,y}),()=>{},false)
    return parts['#dialog'].jumps
  }
  const away=e=>Math.hypot(e.x-home.x,e.y-home.y),gold=g.entities.filter(e=>e.type==='gold')
  mask.fill(0)
  for(let i=0;i<N*N;i++)if(Math.hypot(i%N+.5-home.x,Math.floor(i/N)+.5-home.y)<9)mask[i]=2
  // The vein at home is no news.
  assert.deepEqual(names().map(b=>b.name),['Your TC','Center'])
  assert.equal(finds(g,e=>mask[Math.floor(e.x)+N*Math.floor(e.y)]).length,1)
  // Seen once is enough. It does not have to be in sight now.
  mask.fill(1)
  const all=finds(g,()=>true),veins=all.filter(f=>f.type==='gold')
  assert.ok(veins.length<gold.length/2&&all.some(f=>f.type==='deer'))
  for(const e of gold)assert.ok(veins.some(v=>Math.hypot(v.x-e.x,v.y-e.y)<4))
  const buttons=names(),next=buttons.find(b=>b.name==='Next gold')
  assert.ok(buttons.some(b=>b.name==='Nearest deer')&&!buttons.some(b=>/stone/i.test(b.name)))
  next.onclick()
  const [first]=jumps
  assert.ok(away(first)>11)
  assert.ok(veins.every(v=>away(v)<=11||away(v)>=away(first)))
  // Once it is mined out, the next one takes its place.
  for(const e of gold)if(Math.hypot(e.x-first.x,e.y-first.y)<4)e.amount=0
  names().find(b=>b.name==='Next gold').onclick()
  assert.ok(away(jumps[1])>=away(first)&&Math.hypot(jumps[1].x-first.x,jumps[1].y-first.y)>4)
  assert.ok(!/stone/i.test(parts['#dialog'].innerHTML))
})

test('the shape of a land survives in a saved report',t=>{
  const stored=new Map(),old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage})
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)}})
  const g=land('deepwood')
  g.winner=0
  const {terrain}=battleReport(g)
  assert.ok(terrain.includes('f')&&land('pass').tiles.includes('cliff'))
  assert.equal(saveReport(g,g.players[0],false,timeline(g)),true)
  assert.equal(readReports()[0].field.terrain,terrain)
})
