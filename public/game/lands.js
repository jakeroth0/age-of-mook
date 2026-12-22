// Ground that shapes a battle. Cliffs and deep forest stop every unit, hold the
// end of a wall for free and leave a few ways through that are worth guarding.
// Each land is drawn from the match seed and reads the same from both sides:
// turning the map half way round leaves it unchanged. Only plain arithmetic and
// square roots are used here, because every browser has to agree on every tile.
const N=80,MID=N/2
const sq=x=>x*x
const inside=(x,y)=>x>=0&&y>=0&&x<N&&y<N
const cell=(x,y)=>Math.floor(x)+N*Math.floor(y)
const lerp=(a,b,t)=>a+(b-a)*t
const ground=0,cliff=1,forest=2
const names=['grass','cliff','forest']

export const lands={
  ranges:{name:'Twin Ranges',tag:'Three lanes',
    desc:'Two mountain ranges split the field into three lanes. Meet in the middle or slip around the edge, and switch lanes at the gap halfway.'},
  pass:{name:'High Pass',tag:'Hold the passes',
    desc:'A ridge shelters each side, with only a few passes through. The big gold lies in the valley between them, so close the passes behind you.'},
  gorge:{name:'The Gorge',tag:'Rich ledges',
    desc:'Fight down the open gorge while your villagers climb the ledges beside it. Most of the gold is up there, behind a few narrow ramps.'},
  hills:{name:'Hillforts',tag:'Easy to defend',
    desc:'Every town sits on its own hill with three ramps, quick to wall off but short on gold. The valley between the hills has plenty.'},
  deepwood:{name:'Deepwood',tag:'Forest paths',
    desc:'Thick forest fills the land between clearings. Winding paths decide where armies meet. Trade and gold wait in the clearings.'},
  crown:{name:'Crown Hill',tag:'King of the hill',
    desc:'A ring of cliffs guards the hill in the center, with four ramps up to a Sacred Site and the richest gold on the map.'}
}
export const landIds=Object.keys(lands)
export const isLand=map=>Object.hasOwn(lands,map)

// Smooth noise in 0..1, the same at a point and at its opposite. The second
// kind changes sign instead, for bending a line the same way from both ends.
function noise(seed){
  let n=(seed^0x2f6b1d93)>>>0
  const rand=()=>(n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296
  for(let i=0;i<9;i++)rand()
  const W=64,grid=Array.from({length:W*W},rand)
  const ease=t=>t*t*(3-2*t)
  function sample(x,y){
    const a=Math.floor(x),b=Math.floor(y),u=ease(x-a),v=ease(y-b)
    const at=(i,j)=>grid[(i&63)+W*(j&63)]
    return lerp(lerp(at(a,b),at(a+1,b),u),lerp(at(a,b+1),at(a+1,b+1),u),v)
  }
  const both=(a,b,step,shift)=>[sample(300+a/step+shift*17.3,300+b/step+shift*9.7),sample(300-a/step+shift*17.3,300-b/step+shift*9.7)]
  return {
    rand,
    even:(a,b,step,shift=0)=>{const [p,q]=both(a,b,step,shift);return (p+q)/2},
    odd:(a,b,step,shift=0)=>{const [p,q]=both(a,b,step,shift);return p-q}
  }
}

// Coordinates run from the center of the map: u toward the towns, v across the
// front. Two towns in opposite corners face each other along the diagonal, and
// every other layout lines up along the north and south edges.
const half=Math.SQRT1_2
export function frame(starts){
  const [p,q]=starts
  const duel=starts.length===2&&Math.abs(Math.abs(p.x-q.x)-Math.abs(p.y-q.y))<4
  return duel?{duel,u:(a,b)=>(a+b)*half,v:(a,b)=>(a-b)*half,point:(u,v)=>({x:MID+(u+v)*half,y:MID+(u-v)*half})}:
    {duel,u:(a,b)=>b,v:(a,b)=>a,point:(u,v)=>({x:MID+v,y:MID+u})}
}

// Three Sacred Sites, then the richest gold in pairs of opposite spots. A larger
// match opens more pairs. All in (u, v), so they turn with the towns.
const prizes={
  ranges:{rich:[[0,36],[9,-1],[0,8]]},
  pass:{rich:[[0,13],[0,34],[2,20]]},
  gorge:{rich:[[7,33],[-7,34],[0,9]],sites:[[0,0],[0,28]]},
  hills:{rich:[[0,13],[0,35],[5,21]]},
  deepwood:{rich:[[4,31],[0,5],[-4,31]]},
  crown:{rich:[[5,5],[5,-5],[0,35]]}
}
export function landSpots(map,starts){
  const {duel,point}=frame(starts),{rich,sites=[[0,0],[0,27]]}=prizes[map]
  const wide=duel?1.12:1
  return {
    sites:[[0,-sites[1][1]],sites[0],sites[1]].map(([u,v])=>point(u,v*wide)),
    rich:rich.map(([u,v])=>[point(u,v*wide),point(-u,-v*wide)])
  }
}

// Distance from a point to a segment, squared.
function reach2(a,b,[x1,y1,x2,y2]){
  const dx=x2-x1,dy=y2-y1,t=Math.max(0,Math.min(1,((a-x1)*dx+(b-y1)*dy)/(dx*dx+dy*dy||1)))
  return sq(a-x1-dx*t)+sq(b-y1-dy*t)
}

// Each shape answers for one tile: cliff, forest, or open ground. "way" marks a
// passage that always stays open, however the noise falls.
const shapes={
  ranges({duel,wild}){
    const side=duel?14:14.5,long=duel?25:19.5
    return (a,b,u,v)=>{
      const bend=(wild.even(a,b,9)-.5)*7,off=Math.abs(Math.abs(v)-side-bend)
      if(Math.abs(u)<3.2)return {way:Math.abs(v)<side+8}
      const taper=Math.min(1,(long-Math.abs(u))/4)
      return {kind:Math.abs(u)<long&&off<(1.5+wild.even(a,b,4,1)*2.1)*taper?cliff:ground}
    }
  },
  pass({duel,wild,count}){
    const ridge=duel?10.5:9
    // Read from the north. The south has the same passes, turned around.
    const gaps=count<=2?(duel?[-17,8]:[-16,9]):[-25,1,25]
    return (a,b,u,v)=>{
      const s=u<0?1:-1
      if(Math.abs(u)<ridge+5&&Math.abs(u)>ridge-5&&gaps.some(p=>Math.abs(v*s-p)<3))return {way:true}
      const bend=wild.odd(a,b,8)*2.2*s
      return {kind:Math.abs(Math.abs(u)-ridge-bend)<1.25+wild.even(a,b,4,1)*1.9?cliff:ground}
    }
  },
  gorge({duel,wild}){
    const side=duel?17:18.5,end=duel?22:15.5,ramp=duel?24:30
    return (a,b,u,v)=>{
      const w=Math.abs(v),h=Math.abs(u),bend=(wild.even(a,b,9)-.5)*4
      // Up from each home, and one narrow stair from the gorge floor.
      if(w>side&&Math.abs(w-ramp)<2.7&&Math.abs(h-end)<5)return {way:true}
      if(Math.abs(u*(v<0?-1:1)-5)<2.2&&Math.abs(w-side)<5.5)return {way:true}
      const wall=Math.abs(w-side-bend)<1.3+wild.even(a,b,4,1)*1.5&&h<end+1.5
      const lid=Math.abs(h-end-bend*.3)<1.1+wild.even(a,b,4,2)*1.3&&w>side+bend
      return {kind:wall||lid?cliff:ground}
    }
  },
  hills({wild,towns}){
    return (a,b)=>{
      let near=Infinity,home
      for(const t of towns){
        const d=sq(a-t.a)+sq(b-t.b)
        if(d<near){near=d;home=t}
      }
      near=Math.sqrt(near)
      const p=a-home.a,q=b-home.b
      // One ramp faces the enemy, the others lead out to both sides.
      for(const [cos,sin] of [[1,0],[.42,.907],[.42,-.907]]){
        const f=home.f*cos-home.g*sin,g=home.f*sin+home.g*cos
        if(p*f+q*g>0&&Math.abs(p*g-q*f)<2.7&&near>9&&near<18)return {way:true}
      }
      const wall=12.9+(wild.even(a,b,7)-.5)*2.2
      return {kind:Math.abs(near-wall)<1.05+wild.even(a,b,4,1)*1.1?cliff:ground}
    }
  },
  deepwood({duel,wild,towns}){
    const wide=duel?31:27,clearings=[[0,0,6.4],[-wide,0,6.2],[wide,0,6.2]]
    const at=(u,v)=>duel?[(u+v)*half,(u-v)*half]:[v,u]
    const spots=clearings.map(([v,u,r])=>[...at(u,v),r]),paths=[]
    const near=(p,q)=>Math.sqrt(sq(p[0]-q[0])+sq(p[1]-q[1]))
    for(const t of towns){
      const home=[t.a,t.b]
      paths.push([...home,0,0])
      const sides=spots.slice(1).sort((p,q)=>near(home,p)-near(home,q))
      paths.push([...home,...sides[0].slice(0,2)])
      if(near(home,sides[1])<near(home,sides[0])+6)paths.push([...home,...sides[1].slice(0,2)])
    }
    // Neighbors on the same edge can always reach each other.
    for(const [i,p] of towns.entries())for(const q of towns.slice(i+1)){
      if(near([p.a,p.b],[q.a,q.b])<40)paths.push([p.a,p.b,q.a,q.b])
    }
    for(const [x,y] of spots.slice(1))paths.push([x,y,0,0])
    return (a,b)=>{
      const x=a+wild.odd(a,b,10)*6,y=b+wild.odd(a,b,10,1)*6
      if(spots.some(([p,q,r])=>sq(a-p)+sq(b-q)<sq(r+(wild.even(a,b,5,2)-.5)*2)))return {way:true}
      if(towns.some(t=>sq(a-t.a)+sq(b-t.b)<sq(12.4+(wild.even(a,b,5,2)-.5)*3)))return {way:true}
      const lane=2.25+(wild.even(a,b,6,3)-.5)*1.1
      if(paths.some(p=>reach2(x,y,p)<sq(lane)))return {way:true}
      return {kind:forest}
    }
  },
  crown({wild}){
    return (a,b,u,v)=>{
      const r=Math.sqrt(a*a+b*b)
      if(r<16&&(Math.abs(u)<2.8||Math.abs(v)<2.8))return {way:true}
      return {kind:Math.abs(r-11.3-(wild.even(a,b,6)-.5)*1.8)<1.1+wild.even(a,b,4,1)*1.1?cliff:ground}
    }
  }
}

// Rivals who share an edge get a short ridge between their towns, open at both
// ends. Allies keep the whole edge to themselves.
function spurs(towns,wild){
  const out=[]
  for(const [i,p] of towns.entries())for(const q of towns.slice(i+1)){
    const d=Math.sqrt(sq(p.a-q.a)+sq(p.b-q.b))
    if(p.team===q.team||d>40)continue
    out.push({x:(p.a+q.a)/2,y:(p.b+q.b)/2,nx:(p.a-q.a)/d,ny:(p.b-q.b)/d})
  }
  return (a,b)=>out.some(s=>{
    const off=(a-s.x)*s.nx+(b-s.y)*s.ny,along=Math.abs((b-s.y)*s.nx-(a-s.x)*s.ny)
    return along<6.5&&Math.abs(off+wild.odd(a,b,8,5)*2)<(1+wild.even(a,b,4,1)*1.3)*Math.min(1,(6.5-along)/2)
  })
}

// Dense groves. Every town gets a woodline on each flank, so its walls have
// something to join, and the open field gets a few more to march around.
const wooded={ranges:5,pass:4,gorge:6,hills:7,crown:6}
function groves(map,towns,keep,wild,rand){
  const list=[]
  for(const t of towns)for(const [side,k] of [[1,0],[-1,1]]){
    // Straight out to the side, a little forward or back.
    const lean=(wild.even(t.a,t.b,2,6+k)-.5)*.9,far=14.5+wild.even(t.a,t.b,2,8+k)*2.5
    const f=-t.g*side+t.f*lean,g=t.f*side+t.g*lean,d=Math.sqrt(f*f+g*g)
    if(map!=='hills')list.push({a:t.a+f/d*far,b:t.b+g/d*far,r:2.6+wild.even(t.a,t.b,2,10+k)*1.4})
  }
  const clear=(a,b,r)=>towns.every(t=>sq(a-t.a)+sq(b-t.b)>sq(17+r))&&
    keep.every(k=>sq(a-k.a)+sq(b-k.b)>sq(k.r+r))&&list.every(o=>sq(a-o.a)+sq(b-o.b)>sq(5.5+r+o.r))
  for(let i=0,left=wooded[map]||0;i<260&&left;i++){
    const a=rand()*78-39,b=rand()*78-39,r=2.3+rand()*1.9
    if(!clear(a,b,r)||!clear(-a,-b,r)||a*a+b*b<sq(6+r))continue
    list.push({a,b,r},{a:-a,b:-b,r})
    left--
  }
  return (a,b)=>{
    const wave=(wild.even(a,b,3,12)-.5)*2.8
    return list.some(o=>sq(a-o.a)+sq(b-o.b)<sq(o.r+wave))
  }
}

export function landTiles(map,seed,starts,teams){
  const {duel,u,v}=frame(starts),wild=noise(seed+landIds.indexOf(map)*0x9e3779)
  const towns=starts.map((s,i)=>{
    const a=s.x-MID,b=s.y-MID,d=Math.sqrt(a*a+b*b)||1
    return {a,b,f:-a/d,g:-b/d,team:teams[i]}
  })
  const shape=shapes[map]({duel,wild,towns,count:starts.length})
  const none=()=>false,between=map==='hills'||map==='deepwood'?none:spurs(towns,wild)
  const spots=landSpots(map,starts),keep=[...spots.sites,...spots.rich.flat()].map(p=>({a:p.x-MID,b:p.y-MID,r:4}))
  const woods=map==='deepwood'?none:groves(map,towns,keep,wild,wild.rand)
  const kinds=new Uint8Array(N*N),open=new Uint8Array(N*N),ways=new Uint8Array(N*N)
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const i=y*N+x,a=x+.5-MID,b=y+.5-MID
    const {kind=ground,way}=shape(a,b,u(a,b),v(a,b))
    // A pass stays free of anything that would keep a wall from closing it.
    if(way&&map!=='deepwood')ways[i]=1
    kinds[i]=way?ground:between(a,b)?cliff:kind||(woods(a,b)?forest:ground)
    if(way||towns.some(t=>sq(a-t.a)+sq(b-t.b)<sq(10.6)))open[i]=1
  }
  // Fill pinholes and drop lone rocks, so every edge can be read at a glance.
  for(let pass=0;pass<3;pass++){
    const before=kinds.slice()
    for(let i=0;i<N*N;i++){
      if(open[i]){kinds[i]=ground;continue}
      const x=i%N,y=(i-x)/N,count=[0,0,0]
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        if(dx||dy)count[inside(x+dx,y+dy)?before[i+dx+dy*N]:before[i]]++
      }
      const solid=count[cliff]+count[forest]
      if(before[i]===ground){if(solid>5)kinds[i]=count[cliff]>=count[forest]?cliff:forest}
      else if(solid<3)kinds[i]=ground
    }
  }
  // Ground nobody can walk to becomes part of whatever encloses it.
  const seen=new Uint8Array(N*N),queue=[cell(starts[0].x,starts[0].y)]
  seen[queue[0]]=1
  for(const i of queue){
    const x=i%N
    for(const j of [x?i-1:-1,x<N-1?i+1:-1,i-N,i+N]){
      if(j<0||j>=N*N||seen[j]||kinds[j]!==ground)continue
      seen[j]=1;queue.push(j)
    }
  }
  if(starts.some(s=>!seen[cell(s.x,s.y)]))throw new Error('No way between the towns on '+map)
  const fill=map==='deepwood'?forest:cliff
  return {tiles:Array.from(kinds,(k,i)=>names[k===ground&&!seen[i]?fill:k]),ways}
}
