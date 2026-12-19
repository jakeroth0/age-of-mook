// Fixed anchors keep the two main routes on opposite flanks. The third
// rotates between the north and south edges without advancing the game RNG.
const side=80
const tile=e=>Math.floor(e.x)+side*Math.floor(e.y)
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2

export function scatterPosts(g,place,field){
  const occupied=new Uint8Array(g.blocked)
  for(const e of g.entities)occupied[tile(e)]=1
  // All starting scouts are on the same connected land network.
  const scouts=g.entities.filter(e=>e.type==='scout')
  const connected=field(g,tile(scouts[0]))
  const anchors=[[4,40],[75,39],g.seed&1?[53,2]:[26,77]]
  const chosen=[]
  for(const [ax,ay] of anchors){
    let best,score=Infinity
    for(let y=2;y<side-2;y++)for(let x=2;x<side-2;x++){
      const edge=Math.min(x,y,side-1-x,side-1-y)
      const i=x+y*side,d=(x-ax)**2+(y-ay)**2+(edge>9?10000:0)
      if(d>=score||g.tiles[i]!=='grass'||connected[i]<0)continue
      // Leave space for the stall, its flag and arriving caravans.
      if(occupied[i]||occupied[i-1]||occupied[i+1]||
         occupied[i-side-1]||occupied[i-side]||occupied[i-side+1]||
         occupied[i+side-1]||occupied[i+side]||occupied[i+side+1])continue
      const point={x:x+.5,y:y+.5}
      if(g.starts.some(base=>distance2(base,point)<16**2)||
          scouts.some(scout=>distance2(scout,point)<=14**2)||
          chosen.some(post=>distance2(post,point)<20**2))continue
      best=point
      score=d
    }
    chosen.push(best)
    place(g,'post',-1,best.x,best.y,1,1,1100000+chosen.length)
  }
}

// Distance between endpoints determines value, never the path or time
// spent walking. Very short routes could collect at both ends without moving.
// Even payouts in Age II allow a precise 50% bonus in Age III.
export function tradeGold(home,target,age){
  const d=distance2(home,target)
  return d<36 ? 0 : Math.ceil(d/100)*(age>=3?3:2)
}

const market=e=>e?.type==='market'&&e.hp>0&&e.progress===1
export function tradePartner(g,p,e){
  if(e?.type==='post')return e.p===-1&&e.hp>0
  return market(e)&&e.p!==p.id&&p.team!=null&&g.players[e.p]?.team===p.team
}
export function tradeOrigin(g,p,e){
  const home=g.ids[e.home]
  if(market(home)&&home.p===p.id)return home
  // A surviving trader can be assigned again after rebuilding a market.
  let closest,best=Infinity
  for(const b of g.entities)if(b.p===p.id&&market(b)){
    const d=distance2(e,b)
    if(d<best){closest=b;best=d}
  }
  return closest
}

export function startTrade(g,p,units,target,order){
  const traders=units.filter(e=>e.p===p.id&&e.hp>0&&e.type==='trader')
  if(!traders.length)return 'Select a trader first'
  if(!tradePartner(g,p,target))return 'Choose a neutral trade post or a completed allied market'
  if(!g.masks[p.id][tile(target)])return 'Scout this area first'
  let assigned=false
  for(const e of traders){
    const home=tradeOrigin(g,p,e)
    if(!home)return 'Build a market first'
    const gold=tradeGold(home,target,p.age)
    if(!gold)continue
    // Reissuing the same route should not discard a load in transit.
    const old=e.order
    const returning=old?.kind==='trade'&&old.home===home.id&&old.target===target.id&&old.returning
    e.home=home.id
    order(e,{kind:'trade',home:home.id,target:target.id,returning,gold})
    assigned=true
  }
  if(!assigned)return 'Choose a trading partner at least 6 tiles from your market'
}

export function runTrade(g,p,e,order,walk,contact){
  const route=e.order,home=g.ids[route.home],target=g.ids[route.target]
  if(!market(home)||home.p!==p.id||!tradePartner(g,p,target)){
    order(e,null)
    return
  }
  route.gold=tradeGold(home,target,p.age)
  const dest=route.returning?home:target
  if(!contact(e,dest,.75)){
    if(walk(g,e,dest))order(e,null)
    return
  }
  if(route.returning){
    p.gold+=route.gold
    g.fx.push({type:'trade',p:p.id,x:home.x,y:home.y,tick:g.tick,duration:12,gold:route.gold})
    if(e.pending?.length){order(e,null);return}
  }
  route.returning=!route.returning
}
