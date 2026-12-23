import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createWorld} from '../public/game/world.js'
import {createGame} from '../public/game/sim.js'
import {installMuster} from '../public/game/muster.js'
import {spriteSize} from '../public/game/sprites.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.window={devicePixelRatio:1}
installMuster(await loadImage(readFileSync(new URL('../public/muster.webp',import.meta.url))))

test('every selected unit gets a ring at its own feet, however crowded the field',()=>{
  const canvas=Object.assign(createCanvas(900,600),{clientWidth:900,clientHeight:600})
  const world=createWorld(canvas,Object.assign(createCanvas(144,98),{clientWidth:144,clientHeight:98}))
  const g=createGame({seed:4,map:'valley',players:[{faction:'mooks'},{faction:'burd'}]})
  const soldier=(id,x,y)=>({id,p:0,type:'spear',faction:'mooks',x,y,hp:90,maxHp:90,progress:1,hit:-100,queue:[],pending:[]})
  // Spread across the view, so a ring drawn from a neighbor's origin is far off.
  const squad=[[37,40],[40,40],[43,40],[40,37],[40,43]].map(([x,y],i)=>soldier(9000+i,x+.5,y+.5))
  g.entities=squad;g.masks[0].fill(2);g.fx=[]
  for(const e of squad)g.ids[e.id]=e
  Object.assign(world.camera,{x:40.5,y:40.5,zoom:1.2})
  const shot=selected=>{
    // Let the zoom rest first, so both pictures use the same stored art.
    for(let i=0;i<9;i++)world.draw(g,0,{selected,alpha:1})
    return canvas.getContext('2d').getImageData(0,0,900,600).data
  }
  const plain=shot([]),ringed=shot(squad.map(e=>e.id))
  for(const e of squad){
    const {x,y}=world.screen(e.x,e.y),r=(spriteSize(e).radius+2)*1.2
    let changed=0
    for(let k=0;k<72;k++){
      const a=k*Math.PI/36,u=Math.round(x+Math.cos(a)*r),v=Math.round(y+Math.sin(a)*r*17/33),i=(v*900+u)*4
      if(Math.abs(plain[i]-ringed[i])+Math.abs(plain[i+1]-ringed[i+1])+Math.abs(plain[i+2]-ringed[i+2])>40)changed++
    }
    assert.ok(changed>30,'unit '+e.id+' has '+changed+' of 72 ring samples')
  }
})
