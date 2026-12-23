// Where food and gold lie. A town starts with enough for its first few minutes.
// Everybody finds a second vein, a berry patch and a herd just past the light of
// their Town Center. The richest veins wait where the armies meet. The amounts
// follow the layout of Age of Empires 4, at the prices and the pace of this game.
import {landSpots,isLand} from './lands.js'
import {isCampus} from './campus.js'

const N=80
const sq=x=>x*x
const cell=(x,y)=>Math.floor(x)+N*Math.floor(y)
const d2=(a,b)=>sq(a.x-b.x)+sq(a.y-b.y)
const turn=p=>({x:N-p.x,y:N-p.y})

// Nodes per deposit and the amount in each.
export const deposits={
  home:{type:'gold',count:3,amount:800},
  second:{type:'gold',count:3,amount:900},
  small:{type:'gold',count:3,amount:900},
  rich:{type:'gold',count:5,amount:1200},
  berries:{type:'food',count:4,amount:600},
  herd:{type:'deer',count:6,amount:350}
}
// Tight clumps for veins and bushes, and a loose herd. Where something is in
// the way, the next free tile around the middle takes its place.
const around=[]
for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)around.push([dx,dy])
around.sort((a,b)=>sq(a[0])+sq(a[1])-sq(b[0])-sq(b[1])||a[1]-b[1]||a[0]-b[0])
const cluster={
  gold:[[0,0],[1,0],[0,1],[1,1],[-1,0],...around],
  food:[[0,0],[1,0],[0,1],[-1,0],...around],
  deer:[[0,0],[2,1],[-1,2],[1,-2],[-2,-1],[3,-1],...around]
}

// The richest veins on the older maps, as pairs of facing spots.
const classics={
  valley:[[[35,34],[45,46]],[[45,34],[35,46]],[[27,41],[53,39]]],
  river:[[[27,33],[53,47]],[[53,33],[27,47]],[[9,32],[71,48]]],
  isles:[[[33,33],[47,47]],[[47,33],[33,47]],[[34,40],[46,40]]],
  campus:[[[31,26],[55,49]],[[61,40],[20,51]],[[55,21],[34,53]]],
  pond:[[[33,31],[46,49]],[[9,35],[70,46]],[[10,52],[70,29]]],
  woods:[[[25,29],[55,53]],[[50,29],[29,48]],[[34,41],[62,42]]]
}
// Room for the public circles, which are placed last.
const circles=[[16,40],[40,40],[64,40]].map(([x,y])=>({x,y}))

export function scatterSupplies(g,place,field){
  const land=isLand(g.map),spots=land&&landSpots(g.map,g.starts)
  const sites=land?spots.sites:circles
  const rich=land?spots.rich:classics[g.map].map(pair=>pair.map(([x,y])=>({x,y})))
  const teams=g.players.map(p=>p.team),count=g.starts.length
  const used=new Uint8Array(N*N)
  for(const e of g.entities)used[cell(e.x,e.y)]=1
  // A walk from every town. Cliffs and rivers count, so nobody is sent around
  // the whole map for a vein that only looks close.
  const scouts=g.entities.filter(e=>e.type==='scout')
  const walks=g.starts.map((s,i)=>field(g,cell(scouts[i].x,scouts[i].y)))
  // Independent of the terrain and of the shared random sequence.
  let n=(g.seed^0x6d2b79f5)>>>0
  const rand=()=>(n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296
  for(let i=0;i<7;i++)rand()

  const found=[]
  const free=(x,y)=>x>=1&&y>=1&&x<N-1&&y<N-1&&!used[cell(x,y)]&&g.tiles[cell(x,y)]==='grass'&&!g.ways?.[cell(x,y)]&&walks[0][cell(x,y)]>=0
  // Leave space to stand around a deposit, and to build a camp beside it.
  function room(x,y,r=1){
    let open=0
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if(free(x+dx,y+dy))open++
    return open/sq(2*r+1)
  }
  const apart=(p,gap)=>found.every(f=>d2(f,p)>=sq(gap))&&sites.every(s=>d2(s,p)>=sq(5))
  // The second of two facing deposits is turned around, down to the last bush.
  function put(kind,p,turned=false){
    const {type,count,amount}=deposits[kind],side=turned?-1:1
    let left=count
    for(const [dx,dy] of cluster[type]){
      const x=Math.floor(p.x)+dx*side,y=Math.floor(p.y)+dy*side
      if(!left||!free(x,y))continue
      place(g,type,-1,x+.5,y+.5,amount)
      used[cell(x,y)]=1
      left--
    }
    found.push({x:p.x,y:p.y,kind})
  }
  // The best open tile by a score. Lower is better, and undefined is no.
  function search(score,near,r,least=.6){
    let best,low=Infinity
    const x0=near?Math.max(2,Math.floor(near.x-r)):2,x1=near?Math.min(N-3,Math.floor(near.x+r)):N-3
    const y0=near?Math.max(2,Math.floor(near.y-r)):2,y1=near?Math.min(N-3,Math.floor(near.y+r)):N-3
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      if(!free(x,y))continue
      const p={x:x+.5,y:y+.5},v=score(p,cell(x,y))
      if(v===undefined||v>=low)continue
      const open=room(x,y,2)
      if(open<least)continue
      const total=v+(1-open)*8
      if(total<low){low=total;best=p}
    }
    return best
  }
  // Two towns that mirror each other get exactly the same.
  const opposite=g.starts.map(s=>g.starts.findIndex(q=>d2(q,turn(s))<.01))

  // 1. The richest veins, one pair for a duel and more for a crowd.
  const fitting=p=>free(p.x,p.y)&&room(Math.floor(p.x),Math.floor(p.y),2)>=.6
  for(const pair of rich.slice(0,count<=2?1:count<=4?2:3)){
    let first
    for(const [i,anchor] of pair.entries()){
      const ok=p=>g.starts.every(s=>d2(s,p)>=sq(17))&&apart(p,6)
      const facing=i&&first&&turn(first)
      const p=facing&&d2(facing,anchor)<sq(6)&&ok(facing)&&fitting(facing)?facing:
        search(p=>ok(p)?Math.sqrt(d2(p,anchor)):undefined,anchor,9)
      if(p)put('rich',p,p===facing)
      first??=p
    }
  }
  // 2. What belongs to each town but lies past its first sight.
  const wants=[['second',15.6,1],['berries',16,-1],['herd',17,0]]
  const lean=g.seed&1?1:-1
  for(const [kind,far,side] of wants)for(const [i,home] of g.starts.entries()){
    const twin=opposite[i]
    if(twin>=0&&twin<i){
      const p=found.findLast(f=>f.kind===kind&&f.owner===twin),q=p&&turn(p)
      if(q&&free(q.x,q.y)&&room(Math.floor(q.x),Math.floor(q.y),1)>.5){put(kind,q,true);found.at(-1).owner=i;continue}
    }
    const cx=N/2-home.x,cy=N/2-home.y,c=Math.sqrt(cx*cx+cy*cy)||1
    const rank=(near,gap)=>(p,tile)=>{
      const e=Math.sqrt(d2(p,home))
      if(e<near||e>27||!apart(p,gap))return
      // Not in a neighbor's back yard either.
      if(g.starts.some(s=>s!==home&&d2(s,p)<sq(12.5)))return
      const walk=walks[i][tile]
      // Nobody else should stand closer, least of all a rival.
      let penalty=0
      for(const [j,other] of walks.entries()){
        if(j===i)continue
        const lead=other[tile]-walk
        if(lead<4&&teams[j]!==teams[i])return
        if(lead<4)penalty+=(4-lead)*.8
      }
      const f=((p.x-home.x)*cx+(p.y-home.y)*cy)/(e*c),s=((p.x-home.x)*cy-(p.y-home.y)*cx)/(e*c)
      const want=side?.35:.75
      return Math.abs(e-far)*1.4+Math.abs(f-want)*6+(side&&s*side*lean<0?5:0)+Math.max(0,walk-1.5*e)*.35+penalty
    }
    // Between thick woods and close neighbors, settle for a tighter spot, and
    // as a last resort for the edge of town.
    const p=search(rank(14.6,kind==='herd'?6:7),home,28)||search(rank(14,4.5),home,28,.4)||search(rank(11,4.5),home,28,.36)
    if(p){put(kind,p);found.at(-1).owner=i}
  }
  // 3. Extra deposits in open country, always two at a time.
  const pairs=count<=2?[['small',1],['berries',1],['herd',1]]:count<=4?[['small',2],['berries',2],['herd',1]]:[['small',2],['berries',2],['herd',2]]
  for(const [kind,times] of pairs)for(let k=0;k<times;k++)for(let tries=0;tries<90;tries++){
    const p={x:Math.floor(rand()*74)+3.5,y:Math.floor(rand()*74)+3.5},q=turn(p)
    const fits=p=>free(p.x,p.y)&&room(Math.floor(p.x),Math.floor(p.y),2)>.7&&apart(p,tries<50?10:7)&&g.starts.every(s=>d2(s,p)>=sq(20))
    if(!fits(p)||!fits(q)||d2(p,q)<sq(12))continue
    put(kind,p);put(kind,q,true)
    break
  }
  // 4. Loose trees for scenery. They stay out of everybody's way. The campus
  // planted its own.
  for(let i=0,groves=isCampus(g.map)?0:land?12:28;i<groves;i++){
    const x=Math.floor(rand()*76)+2,y=Math.floor(rand()*76)+2
    for(let k=0;k<10;k++){
      const a=x+Math.floor(rand()*5)-2,b=y+Math.floor(rand()*4)-2
      const p={x:a+.5,y:b+.5}
      if(!free(a,b)||g.starts.some(s=>d2(s,p)<105)||found.some(f=>d2(f,p)<sq(3.2))||sites.some(s=>d2(s,p)<sq(3.4)))continue
      place(g,'wood',-1,p.x,p.y,260)
      used[cell(a,b)]=1
    }
  }
  return found
}
