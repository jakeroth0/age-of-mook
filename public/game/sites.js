import {milestone} from './results-data.js'
import {isLand,landSpots} from './lands.js'

// A site is walkable public terrain, never an attackable or harvestable object.
// Anchor three clearings along the front without advancing the shared RNG.
export const siteRadius=2.5
const captureTicks=50
// Every site pays whoever raised the banner there, as in Age of Empires 4. That
// makes a single one worth holding, long before anybody owns all three.
export const siteGold=2
export function siteIncome(g,p){
  if(!g.sites||g.tick%10)return 0
  return siteGold*g.sites.reduce((n,site)=>n+(site.owner===p.id),0)
}
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
const tile=e=>Math.floor(e.x)+80*Math.floor(e.y)
const team=(g,id)=>g.players[id]?.team

export function scatterSites(g,field){
  const occupied=new Uint8Array(g.blocked)
  for(const e of g.entities)occupied[tile(e)]=1
  const connected=field(g,tile(g.entities.find(e=>e.type==='scout')))
  const sites=g.sites=[]
  const prizes=g.entities.filter(e=>e.type==='relic'||e.type==='post')
  // The newer lands choose their own three places and keep them clear.
  const land=isLand(g.map),anchors=land?landSpots(g.map,g.starts).sites:[16,40,64].map(x=>({x,y:40}))
  const [top,bottom]=land?[8,71]:[23,56],space=land?3.4:6
  for(const anchor of anchors){
    let best,score=Infinity
    for(let y=top;y<=bottom;y++)for(let x=8;x<=71;x++){
      const i=x+80*y
      if(occupied[i]||connected[i]<0||g.tiles[i]!=='grass')continue
      let d=(x+.5-anchor.x)**2+(y+.5-anchor.y)**2
      if(d>=score)continue
      const pt={x:x+.5,y:y+.5}
      if(g.starts.some(base=>distance2(base,pt)<17**2)||
          sites.some(s=>distance2(s,pt)<15**2)||prizes.some(r=>distance2(r,pt)<space**2))continue
      // Prefer a clear ring even on a wooded or river map.
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        if(occupied[i+dx+80*dy])d+=dx*dx+dy*dy<4?360:45
      }
      if(d<score){best=pt;score=d}
    }
    if(!best)throw new Error('No reachable Sacred Site')
    sites.push({...best,owner:null,claim:null,progress:0,ticks:0,contested:false})
  }
}

export function siteCount(g,p){
  return g.sites.filter(site=>team(g,site.owner)===p.team).length
}

function resetClaim(site){
  site.claim=null
  site.ticks=site.progress=0
}

// Captures take five seconds. An army can remove a rival's banner, but
// an empty-handed monk must stay inside the neutral circle to raise one.
// Count living players once at the end of each tick, after deaths resolve.
export function updateSites(g,endOfTick,isUnit){
  for(const site of g.sites){
    if(g.players[site.owner]?.dead){
      const side=team(g,site.owner)
      site.owner=g.players.find(p=>!p.dead&&p.team===side)?.id??null
      if(site.owner===null)resetClaim(site)
    }
    if(!endOfTick)continue
    let present=null,monk=null
    site.contested=false
    for(const e of g.entities){
      if(e.p<0||!isUnit(e)||e.type==='worker'||e.type==='trader'||e.carrying||
         e.stun>0||distance2(site,e)>siteRadius**2)continue
      if(present!==null&&team(g,present)!==team(g,e.p)){site.contested=true;break}
      present??=e.p
      if(e.type==='monk')monk??=e.p
    }
    const pid=site.owner===null?monk:present
    if(site.contested||pid===null||team(g,pid)===team(g,site.owner)){
      resetClaim(site)
      continue
    }
    if(team(g,site.claim)!==team(g,pid))resetClaim(site)
    site.claim=pid
    site.progress=++site.ticks/captureTicks
    if(site.ticks<captureTicks)continue
    site.owner=site.owner===null?pid:null
    if(site.owner!==null)milestone(g,g.players[pid],'site','claim')
    resetClaim(site)
  }
}

// Neutral sites are the safest destination for an unescorted monk. Allies
// who already started a claim can finish it without another trip.
export function monkSite(g,p,unit){
  let best,score=Infinity
  for(const site of g.sites){
    if(team(g,site.owner)===p.team||site.contested)continue
    if(site.claim!==null&&site.claim!==p.id&&team(g,site.claim)===p.team)continue
    const d=distance2(unit,site)+(site.owner===null?0:6400)
    if(d<score){best=site;score=d}
  }
  return best
}

export function nearestRivalSite(g,p,side){
  return g.sites.filter(s=>team(g,s.owner)===side)
    .sort((a,b)=>distance2(g.starts[p.id],a)-distance2(g.starts[p.id],b))[0]
}
