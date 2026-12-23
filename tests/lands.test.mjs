import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,tick,canBuild,plotMap} from '../public/game/sim.js'
import {lands,landIds} from '../public/game/lands.js'
import {planWall} from '../public/game/wall-plan.js'

const clans=['mooks','burd','mooch','salmon','husky','josh']
const crew=(n,team)=>Array.from({length:n},(_,i)=>({name:clans[i],faction:clans[i],...(team?{team:team[i],bot:team[i]===2}:{})}))
const setups=[...[2,3,4,5,6].map(n=>({label:n+' seats',players:crew(n)})),
  {label:'2v2',format:'2v2',players:crew(4)},{label:'3v3',format:'3v3',players:crew(6)},{label:'2v2v2',format:'2v2v2',players:crew(6)},
  {label:'4v2',format:'4v2',players:crew(6,[1,1,1,1,2,2])},
  {label:'1 friend, 4 computers',format:'coop',players:crew(5,[1,2,2,2,2])},{label:'5 friends, 1 computer',format:'coop',players:crew(6,[1,1,1,1,1,2])}]
const cell=e=>Math.floor(e.x)+80*Math.floor(e.y)
function walk(g,from,shut=[]){
  const out=new Int16Array(6400).fill(-1),queue=[cell(from)],closed=new Set(shut)
  out[queue[0]]=0
  for(const i of queue)for(const j of [i%80?i-1:-1,i%80<79?i+1:-1,i-80,i+80]){
    if(j<0||j>=6400||out[j]>=0||g.blocked[j]||closed.has(j))continue
    out[j]=out[i]+1;queue.push(j)
  }
  return out
}
const make=(map,setup,seed=42)=>createGame({map,seed,objectives:true,landmarks:true,...setup})

test('every land has a name, natural walls and open ground between the towns for every match type',()=>{
  assert.equal(landIds.length,6)
  for(const map of landIds){
    assert.ok(lands[map].name&&lands[map].tag&&lands[map].desc)
    for(const {label,...setup} of setups)for(const seed of [3,42]){
      const g=make(map,setup,seed),text=map+' '+label+' #'+seed
      const solid=g.tiles.filter(t=>t==='cliff'||t==='forest').length
      assert.ok(solid>350&&solid<4600,text+' has '+solid+' solid tiles')
      g.tiles.forEach((t,i)=>{if(t==='cliff'||t==='forest')assert.equal(g.blocked[i],1)})
      const paths=walk(g,g.entities.find(e=>e.type==='scout'))
      for(const e of g.entities){
        if(e.type==='keep')continue
        assert.ok(paths[cell(e)]>=0,text+' '+e.type+' cut off at '+e.x+','+e.y)
        if(e.p<0)assert.equal(g.blocked[cell(e)],0,text+' '+e.type)
      }
      // Nothing walkable is sealed inside the rock.
      assert.equal(g.blocked.findIndex((b,i)=>!b&&paths[i]<0),-1,text)
      for(const home of g.starts)for(let dy=-10;dy<=10;dy++)for(let dx=-10;dx<=10;dx++){
        if(dx*dx+dy*dy>100)continue
        assert.equal(g.tiles[cell({x:home.x+dx,y:home.y+dy})],'grass',text+' crowds a town')
      }
      assert.equal(g.sites.length,3,text)
      assert.equal(g.entities.filter(e=>e.type==='relic').length,5,text)
      assert.equal(g.entities.filter(e=>e.type==='post').length,3,text)
    }
  }
})

test('a land follows its seed and gives both sides of a duel the same ground and the same riches',()=>{
  for(const map of landIds)for(const setup of [setups[0],setups[2],setups[5]]){
    const g=make(map,setup),again=make(map,setup),other=make(map,setup,43)
    assert.deepEqual(g.tiles,again.tiles)
    assert.notDeepEqual(g.tiles,other.tiles,map)
    for(let i=0;i<3200;i++)assert.equal(g.tiles[i],g.tiles[6399-i],map+' tile '+i)
    const riches=new Set(g.entities.filter(e=>['gold','food','deer'].includes(e.type)).map(e=>e.type+cell(e)+':'+(e.amount)))
    if(setup===setups[0])for(const e of g.entities)if(['gold','food','deer'].includes(e.type))
      assert.ok(riches.has(e.type+(6399-cell(e))+':'+e.amount),map+' '+e.type+' has no counterpart')
  }
})

test('cliffs and deep forest refuse buildings and hold both ends of a wall across a ramp',()=>{
  const g=make('hills',setups[0]),p=g.players[0],home=g.starts[0]
  g.masks[0].fill(2)
  const i=g.tiles.findIndex((t,i)=>t==='cliff'&&i%80>2)
  assert.equal(canBuild(g,0,'house',i%80+.5,Math.floor(i/80)+.5),false)
  // Walk around town where the fewest tiles are open, and close every gap.
  let gaps=[],open=Infinity
  for(let r=11;r<16;r+=.25){
    const ring=[]
    for(let y=0;y<80;y++)for(let x=0;x<80;x++){
      const d=Math.hypot(x+.5-home.x,y+.5-home.y)
      if(d>=r&&d<r+1.7&&!g.blocked[y*80+x])ring.push({x:x+.5,y:y+.5})
    }
    if(ring.length>=open)continue
    open=ring.length;gaps=[]
    while(ring.length){
      const gap=[ring.pop()]
      for(const a of gap)for(let k=ring.length-1;k>=0;k--)if(Math.abs(ring[k].x-a.x)<=1&&Math.abs(ring[k].y-a.y)<=1)gap.push(...ring.splice(k,1))
      gaps.push(gap)
    }
  }
  assert.ok(gaps.length>=2&&gaps.length<=4,'a hill has two to four ways in, found '+gaps.length)
  assert.ok(gaps.every(gap=>gap.length<=16))
  const outside=g.starts[1]
  assert.ok(walk(g,g.entities.find(e=>e.type==='scout'))[cell({x:outside.x+3,y:outside.y})]>=0)
  assert.equal(walk(g,g.entities.find(e=>e.type==='scout'),gaps.flat().map(cell))[cell({x:outside.x+3,y:outside.y})],-1,'closing the ramps closes the town')
  // One wall from cliff to cliff needs no post on the rock itself.
  const gap=gaps[0],mid=gap[Math.floor(gap.length/2)]
  let best
  for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){
    const reach=s=>{for(let k=0;k<9;k++){const x=mid.x+dx*k*s,y=mid.y+dy*k*s;if(x<0||y<0||x>79||y>79)return;if(g.blocked[cell({x,y})])return {x,y}}}
    const a=reach(-1),b=reach(1)
    if(a&&b&&(!best||Math.hypot(a.x-b.x,a.y-b.y)<Math.hypot(best.a.x-best.b.x,best.a.y-best.b.y)))best={a,b}
  }
  const plan=planWall(best.a,best.b,plotMap(g,0,'palisade'))
  assert.equal(plan.reason,undefined)
  assert.ok(plan.points.length<=9&&plan.joins.length>=2,JSON.stringify(plan))
})

test('an army finds its way over the ridge instead of through it',()=>{
  for(const map of ['ranges','pass','crown']){
    const g=make(map,setups[0]),rider=g.entities.find(e=>e.type==='scout'),goal=g.starts[1]
    assert.equal(command(g,0,{kind:'move',ids:[rider.id],x:goal.x-4,y:goal.y-4}),undefined)
    for(let i=0;i<420&&rider.order&&rider.hp>0;i++){
      tick(g)
      assert.ok(!g.blocked[cell(rider)],map+' rider inside the rock')
      rider.hp=rider.maxHp
    }
    assert.ok(Math.hypot(rider.x-goal.x,rider.y-goal.y)<9,map+' rider got to '+rider.x+','+rider.y)
  }
})
