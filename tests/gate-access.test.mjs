import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,place,command,tick} from '../public/game/sim.js'
import {movementGrid} from '../public/game/defenses.js'

const cell=e=>Math.floor(e.y)*80+Math.floor(e.x)
const gap={x:35.5,y:34.5}
const goal={kind:'move',x:32.5,y:38.5}
const order=(g,u,action)=>assert.equal(command(g,u.p,{...action,ids:[u.id]}),undefined)

// One crossing, no way around the wall. Give each seat a villager going
// to the same far-bank tile so a cached route must respect team ownership.
function crossing(format,type){
  const factions=['mooks','husky','burd','davis','mooch','salmon']
  const players=factions.slice(0,format==='3v3'?6:2).map(faction=>({faction}))
  const g=createGame({format,players,seed:42,map:'campus'})
  for(let x=0;x<80;x++){
    if(x>=33&&x<=37)continue
    g.tiles[34*80+x]='water'
    g.blocked[34*80+x]=1
  }
  // Include a non-host owner and reverse which team arrives first.
  const owner=type==='wall'?1:0
  for(const dx of [-2,-1,1,2])place(g,type,owner,gap.x+dx,gap.y)
  const workers=p=>g.entities.filter(e=>e.type==='worker'&&e.p===p)
  const builder=Object.assign(workers(owner)[0],{x:34.5,y:33.5,order:null})
  const travelers=g.players.map(p=>Object.assign(workers(p.id)[1],{x:32.5+p.id,y:31.5,order:null}))
  Object.assign(travelers[1-owner],{x:gap.x,y:gap.y-1})
  g.players[owner].age=type==='wall'?2:1
  for(let i=0;i<3;i++)tick(g)
  order(g,builder,{kind:'build',type,...gap})
  return {g,builder,travelers}
}

for(const [wall,gate] of [['palisade','gate'],['wall','stonegate']]){
  for(const format of ['3v3','ffa']){
    test(format+' '+gate+' on an unfinished '+wall+' opens only to its team after completion',()=>{
      const {g,builder,travelers}=crossing(format,wall)
      const index=cell(gap),segment=g.entities.at(-1)
      const owner=g.players[builder.p].team
      const blocked=p=>movementGrid(g,p.team)[index]
      // Exercise a section that is only planned and a partially built one.
      for(const p of g.players)assert.equal(blocked(p),0)
      if(format==='3v3')for(let i=0;i<6;i++)tick(g)
      assert.equal(segment.type,wall)
      assert.ok(segment.progress<1)
      assert.equal(!segment.plan,format==='3v3')
      for(const p of g.players)assert.equal(blocked(p),format==='3v3'?1:0)
      order(g,builder,{kind:'build',type:gate,...gap})
      assert.equal(segment.type,gate)
      assert.ok(segment.progress<1)
      if(segment.plan)tick(g)
      assert.equal(g.fences[index],segment.id)
      for(const w of travelers)order(g,w,goal)
      for(let i=0;i<100&&segment.progress<1;i++){
        for(const p of g.players)assert.equal(blocked(p),1)
        tick(g)
        assert.ok(travelers.every(w=>w.y<34))
      }
      assert.equal(segment.progress,1)
      assert.equal(g.blocked[index],1,'an open gate still occupies its footprint')
      for(const p of g.players)assert.equal(blocked(p),p.team===owner?0:1)

      for(const w of travelers)order(g,w,goal)
      const entered=new Set()
      for(let i=0;i<90;i++){
        tick(g)
        for(const w of travelers){
          if(cell(w)===index)entered.add(w.p)
          if(g.players[w.p].team!==owner)assert.ok(w.y<34,'an opponent crossed the gate')
        }
      }
      const allowed=format==='3v3'?[builder.p,builder.p+2,builder.p+4]:[builder.p]
      assert.deepEqual([...entered].sort(),allowed)
      for(const w of travelers)if(entered.has(w.p))assert.ok(w.y>36)
    })
  }
}
