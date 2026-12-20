// Deterministic simulation time, never browser/network or human play time.
// Run here or with an archived simulator to compare opening pace and outcomes.
import {createGame, tick, POWERS} from '../public/game/sim.js'
import {counters} from '../public/game/results-data.js'

const terrain=['valley','isles','river','campus','pond','woods']
const six=process.argv.includes('--six')
const seeds=process.argv.slice(2).filter(s=>s!=='--six').map(Number)
if(!seeds.length)for(let i=1;i<=(six?terrain.length:18);i++)seeds.push(i)
if(seeds.some(seed=>!Number.isSafeInteger(seed)||seed<1))throw Error('Supply positive integer seeds.')
const time=t=>Math.floor(t/600)+':'+String(Math.floor(t/10)%60).padStart(2,'0')
const factions=Object.keys(POWERS)
const durations=[]
for(const seed of seeds){
  const format=six?'ffa':['4v2','ffa','3v3'][seed%3]
  const map=six?terrain[(seed-1)%terrain.length]:'valley'
  const players=Array.from({length:six||format!=='ffa'?6:2},(_,i)=>({
    name:'AI '+i,bot:true,faction:factions[(seed+i)%factions.length]
  }))
  const g=createGame({objectives:true,landmarks:true,map,format,players,seed})
  while(g.winner===null&&g.tick<18000)tick(g)
  const first=age=>{
    const events=g.players.map(p=>counters(p).ages[age]).filter(Boolean)
    return events.length?time(Math.min(...events)):'-'
  }
  const result=g.winner===null?'time limit':g.winner===-1?'draw':g.victoryKind||'conquest'
  console.log(seed,map,format,time(g.tick),result,'Age II',first(2),'III',first(3))
  if(g.winner!==null)durations.push(g.tick)
}
durations.sort((a,b)=>a-b)
const n=durations.length
console.log('Completed',n,'of',seeds.length)
if(n)console.log('Median',time((durations[Math.floor((n-1)/2)]+durations[Math.floor(n/2)])/2),
  '15–25 minutes',durations.filter(t=>t>=9000&&t<=15000).length,'of',n)
