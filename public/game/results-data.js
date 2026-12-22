import { ARMIES, PALETTE } from './colors.js'
import { playerScore } from './score.js'
// Reports are derived locally on every replay, including reconnects. Keep them
// separate from game state, orders, fog, and the simulation's random sequence.
const logs = new WeakMap()
const history = new WeakMap()
const battlefields = new WeakMap()
const civilian = new Set(['worker','trader','monk'])

// Group nearby enemy kills while they're happening. Tracking fatalities at
// the source excludes surrender, cancellation and the rest of a fallen town.
// Don't let long games or sandbox stress tests accumulate an unbounded log.
const maxBattles=64
const changes=['kills','lost','workers','buildings']
export function reportCasualty(g,p,e){
  const fights=battlefields.get(g)?.fights
  if(!fights)return
  let battle,nearest=8**2
  for(const f of fights){
    if(g.tick-f.end>150||g.tick-f.start>900)continue
    const d=(f.x-e.x)**2+(f.y-e.y)**2
    if(d<=nearest){nearest=d;battle=f}
  }
  if(!battle){
    if(fights.length>=maxBattles){
      const smallest=fights.reduce((a,b)=>a.size<=b.size?a:b)
      fights.splice(fights.indexOf(smallest),1)
    }
    battle={start:g.tick,end:g.tick,x:e.x,y:e.y,size:0,
      rows:g.players.map(()=>({kills:0,lost:0,workers:0,buildings:0}))}
    fights.push(battle)
  }
  battle.end=g.tick
  battle.size++
  battle.x+=(e.x-battle.x)/battle.size
  battle.y+=(e.y-battle.y)/battle.size
  const defender=battle.rows[e.p]
  if(e.queue)defender.buildings++
  else{
    battle.rows[p.id].kills++
    defender.lost++
    if(e.type==='worker')defender.workers++
  }
}

// Retain the opening forest and terrain so the original battlefield survives
// resource depletion. Only the final report may display rival positions.
function recordField(g){
  const tiles=g.tiles.map(tile=>({water:'w',sand:'s',bridge:'b',cliff:'c',forest:'f'})[tile]||'.')
  for(const e of g.entities)if(e.type==='wood')tiles[Math.floor(e.y)*80+Math.floor(e.x)]='t'
  battlefields.set(g,{terrain:tiles.join(''),starts:g.starts.map(({x,y})=>[x,y]),fights:[]})
}
export function battleReport(g){
  const field=battlefields.get(g)
  if(g.winner===null||!field)return null
  return {...field,sites:(g.sites||[]).map(({x,y})=>[x,y])}
}

// Elapsed time matters for decimated histories and irregular final samples.
export function incomeRate(points,i,id){
  let j=i
  while(j>0&&points[i].tick-points[j].tick<600)j--
  const elapsed=points[i].tick-points[j].tick
  return elapsed?Math.round((points[i].rows[id].earned-points[j].rows[id].earned)*600/elapsed):0
}

export function battleWindow(points,fight){
  const start=Math.max(0,points.findLastIndex(s=>s.tick<=fight.start-300))
  const i=points.findIndex(s=>s.tick>=fight.end+300)
  const end=i<0?points.length-1:i
  const rows=points[start].rows.map((a,id)=>{
    const b=points[end].rows[id]
    return {pop:b.pop-a.pop,army:b.army-a.army,workers:b.workers-a.workers,
      rate:incomeRate(points,end,id)-incomeRate(points,start,id)}
  })
  return {start,end,rows}
}
export function counters(p) {
  if (!logs.has(p)) logs.set(p, {
    food:0,gold:0,trade:0,bonus:0,stolen:0,
    units:0,troops:0,lost:0,razed:0,completed:0,damage:0,powers:0,spells:0,
    deposits:0,upgrades:0,peak:p.pop,ages:[null,0,null,null],
    firsts:new Set(),events:[]
  })
  return logs.get(p)
}

// Record only the first of each unit, building and research type. This bounds
// long games even when replacing the same wall or training hundreds of troops.
export function milestone(g,p,kind,type) {
  const log=counters(p)
  if (kind==='age') log.ages[p.age]=g.tick
  if (kind==='tech') log.upgrades++
  if (kind==='built') log.completed++
  if (kind==='trained') {
    log.units++
    if (!civilian.has(type)) log.troops++
    log.peak=Math.max(log.peak,p.pop)
  }
  const key=kind+':'+type
  if (!log.firsts.has(key)) {
    log.firsts.add(key)
    log.events.push({tick:g.tick,kind,type})
  }
}

function snapshot(g) {
  const rows=g.players.map(p=>{
    const r=counters(p)
    const gathered=r.food+r.gold
    return {
      pop:p.pop,workers:0,army:0,structures:0,age:p.age,
      kills:p.kills,lost:r.lost,razed:p.buildings,relics:p.relics,
      gathered,earned:gathered+r.trade+r.bonus+r.stolen,
      stock:p.food+p.gold,
      food:r.food,gold:r.gold,trade:r.trade,upgrades:r.upgrades,score:playerScore(p,r)
    }
  })
  for (const e of g.entities) {
    if (e.p<0 || e.hp<=0 || e.sheltered) continue
    const row=rows[e.p]
    if (e.queue) {
      if (e.progress===1) row.structures++
    } else if (e.type==='worker') row.workers++
    else if (!civilian.has(e.type)) row.army++
  }
  // Sheltered villagers are still alive and consuming population slots.
  for (const e of Object.values(g.sheltered)) rows[e.p].workers++
  return {tick:g.tick,rows}
}

export function sampleReport(g) {
  if (!history.has(g)){
    history.set(g,{step:50,points:[]})
    recordField(g)
  }
  const h=history.get(g)
  if (g.tick%h.step) return
  h.points.push(snapshot(g))
  if (h.points.length>360) {
    h.points=h.points.filter((_,i)=>i%2===0)
    h.step*=2
  }
}

// A surrender or power can finish the battle between normal tick samples.
// Always compute the current point without mutating the stored timeline.
export function timeline(g) {
  const points=(history.get(g)?.points || []).filter(s=>s.tick<g.tick)
  points.push(snapshot(g))
  return points
}

// During live play nobody can inspect a rival’s current economy via the
// post-elimination dialog. The final shared report unlocks at victory.
export function reportPlayers(g,player,lineup) {
  return g.winner===null ? [player] : lineup
}

// Persist only the finished report. Never serialize a game, room, chat,
// connection, command or session object. Numeric vectors keep 5 games small.
const storageKey='aom.browser.reports.v1'
const saved=new WeakMap()
const legacyStats=['pop','workers','army','structures','age','kills','lost','razed','relics',
  'gathered','earned','stock','food','gold','trade','upgrades']
const stats=[...legacyStats,'score']
const totals=['units','troops','lost','razed','completed','damage','powers','spells','deposits','peak','bonus','stolen']
const pack=(row,keys)=>keys.map(key=>row[key])
function unpack(values,keys){
  if(!Array.isArray(values)||values.length!==keys.length||!values.every(valid))throw Error('Invalid stats')
  return Object.fromEntries(keys.map((key,i)=>[key,values[i]]))
}
const valid=n=>Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER
const index=(n,limit)=>Number.isInteger(n)&&n>=0&&n<limit
const word=s=>typeof s==='string'&&/^[A-Za-z0-9]+$/.test(s)&&s.length<=60

// The relay can return other fields. Keep only bounded, numeric measurements
// for this match's human seats, and validate them again on local playback.
const counts=['ping_samples','orders','peer_batches','http_samples','checks','desyncs','reconnects','socket_drops','up_bytes','down_bytes']
const timings=['ping_ms','ping_p95','jitter_p95','order_ms','order_p95','relay_ms','relay_p95','fps','fps_low','tick_tenths','buffer_ms']
function networkRows(reports,players,match){
  if(!Array.isArray(reports))return []
  const rows=[]
  for(const r of reports.slice(0,6)){
    if(!index(r?.seat,players.length)||players[r.seat].bot||rows.some(s=>s.seat===r.seat)||
      !index(r.match_id,2**31)||!index(r.finished,2))continue
    match??=r.match_id
    if(r.match_id!==match)continue
    const row={seat:r.seat,match_id:match,finished:r.finished}
    for(const key of counts)row[key]=index(r[key],1e12+1)?r[key]:null
    for(const key of timings)row[key]=index(r[key],60001)?r[key]:null
    rows.push(row)
  }
  return rows
}

// The report may reopen while the final samples are on their way. Fetch
// once per game, independently of the modal and without retaining a session.
const networkLookups=new WeakMap()
export function loadNetworkReport(g,query){
  if(g.winner===null||typeof query!=='function')return
  if(!networkLookups.has(g)){
    const task=Promise.resolve().then(query).then(result=>{
      const rows=networkRows(result,g.players,g.seed)
      if(rows.length&&saved.has(g)){
        const list=readList()
        const item=list.find(r=>r?.online&&r.date===saved.get(g)&&r.match_id===g.seed)
        // Never restore a cleared or evicted match, or sacrifice older games
        // to fit these optional stats if storage has filled up.
        if(item){
          item.network=rows
          try{localStorage.setItem(storageKey,JSON.stringify(list))}catch{}
        }
      }
      return rows
    }).catch(()=>[])
    networkLookups.set(g,task)
  }
  return networkLookups.get(g)
}
function encodeField(field){
  if(!field)return
  const {terrain,starts,sites,fights}=field
  return {terrain,starts,sites,fights:fights.map(f=>[f.start,f.end,f.x,f.y,...f.rows.map(row=>pack(row,changes))])}
}
function decodeField(field,count,duration){
  if(!field)return null // Reports saved before battle tracking.
  const {terrain,starts,sites,fights}=field
  const pos=a=>Array.isArray(a)&&a.length===2&&a.every(n=>valid(n)&&n<80)
  if(typeof terrain!=='string'||!/^([wbstcf.]{6400})$/.test(terrain)||
    !Array.isArray(starts)||starts.length!==count||!starts.every(pos)||
    !Array.isArray(sites)||sites.length>3||!sites.every(pos)||
    !Array.isArray(fights)||fights.length>maxBattles)throw Error('Invalid battlefield')
  return {terrain,starts,sites,fights:fights.map(([start,end,x,y,...values])=>{
    if(!valid(start)||!valid(end)||start>end||end>duration||!pos([x,y])||values.length!==count)
      throw Error('Invalid battle')
    const rows=values.map(row=>unpack(row,changes))
    const size=rows.reduce((n,r)=>n+r.lost+r.buildings,0)
    return {start,end,x,y,rows,size}
  })}
}
function decode({date,map,format,winner,local,online,players,points,field,match_id,network}){
  if(!valid(date)||date>8.64e15||!word(map)||!['ffa','2v2','3v3','2v2v2','4v2','coop'].includes(format)||
    !Array.isArray(players)||players.length<2||players.length>6||!index(local,players.length)||
    !(winner===-1||index(winner,players.length))||!Array.isArray(points)||!points.length||points.length>361)return
  // Older reports never tracked cumulative construction per sample, so we
  // can't recover historical scores. Use one consistent row width per game.
  const keys=points[0]?.[1]?.length===legacyStats.length?legacyStats:stats
  let prev=-1
  const series=points.map(([tick,...rows])=>{
    if(!valid(tick)||tick<=prev||rows.length!==players.length)throw Error('Invalid time')
    prev=tick
    return {tick,rows:rows.map(row=>unpack(row,keys))}
  })
  const rows=players.map(({name,faction,color,team,bot,deeds,paths,ages,events,counts},id)=>{
    if(typeof name!=='string'||name.length>80||!word(faction)||!Object.hasOwn(ARMIES,faction)||
      !PALETTE.includes(color)||!index(team,7)||!index(deeds,8)||
      !Array.isArray(paths)||paths.length!==2||!paths.every(n=>n===null||index(n,2))||
      !Array.isArray(ages)||ages.length!==4||!ages.every(n=>n===null||valid(n))||
      !Array.isArray(events)||events.length>256||!events.every(e=>valid(e.tick)&&word(e.kind)&&word(e.type)))
      throw Error('Invalid player')
    const last=series.at(-1).rows[id]
    const player={name,faction,color,team,bot:!!bot,deeds,id,age:last.age,buildings:last.razed,
      paths:{2:paths[0],3:paths[1]}}
    return {player,u:{...last,...unpack(counts,totals),ages,events}}
  })
  const p=rows[local].player,teams=format!=='ffa',winningTeam=rows[winner]?.player.team
  if(teams)rows.sort((a,b)=>a.player.team-b.player.team)
  return {g:{map,format,winner,tick:prev},p,teams,rows,points:series,date,online:!!online,
    network:online&&index(match_id,2**31)?networkRows(network,players,match_id):[],
    field:decodeField(field,players.length,prev),
    won:player=>winner>=0&&(teams?player.team===winningTeam:player.id===winner)}
}
function readList(){
  try{
    const items=JSON.parse(localStorage.getItem(storageKey))
    return Array.isArray(items)?items.slice(0,5):[]
  }catch{return []}
}
export function readReports(){
  return readList().flatMap(item=>{
    try{const report=decode(item);return report?[report]:[]}catch{return []}
  })
}
export function clearReports(){
  try{localStorage.removeItem(storageKey);return true}catch{return false}
}
export function saveReport(g,p,online,points){
  if(g.winner===null||saved.has(g))return
  const item={date:Date.now(),map:g.map,format:g.format,winner:g.winner,local:p.id,online:!!online,
    match_id:online?g.seed:undefined,
    field:encodeField(battleReport(g)),
    players:g.players.map(player=>{
      const {name,faction,color,team,bot,deeds,paths}=player,r=counters(player)
      return {name,faction,color,team,bot,deeds,paths:[paths[2],paths[3]],ages:r.ages,
        events:r.events.map(({tick,kind,type})=>({tick,kind,type})),counts:pack(r,totals)}
    }),
    points:points.map(s=>[s.tick,...s.rows.map(row=>pack(row,stats))])}
  const list=[item,...readList().slice(0,4)]
  while(list.length){
    try{localStorage.setItem(storageKey,JSON.stringify(list));saved.set(g,item.date);return true}
    catch{list.pop()}
  }
  return false
}
