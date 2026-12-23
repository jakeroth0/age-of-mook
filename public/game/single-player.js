import {clans} from './lineups.js'

// Only show sides a human may choose. The opposing pair is always AI.
export const sides=type=>type==='4v2'||type==='coop'?[1]:type==='2v2v2'?[1,2,3]:[1,2]
export const seats=type=>type==='2v2'?4:6

// Keep edits to unused seats while changing the match format. Rotate the
// teams from the human's seat, just like the simulation's default layout.
export function computerSeats(choices,format,bots,team){
  if(format==='ffa')return choices.slice(0,bots).map(choice=>({...choice}))
  if(format==='4v2')return choices.slice(0,5).map((choice,i)=>({...choice,team:i<3?1:2}))
  const teams=sides(format)
  return choices.slice(0,seats(format)-1).map((choice,index)=>({
    ...choice,team:teams[(index+team)%teams.length]
  }))
}

export function commonDifficulty(rows){
  return rows.every(row=>row.difficulty===rows[0].difficulty)?rows[0].difficulty:'mixed'
}

// Choose random clans once, before creating the simulation. Reserve every
// explicit pick first. Players may intentionally choose a mirror matchup.
export function soloPlayers(human,rows,random=Math.random){
  const taken=new Set([human.faction,...rows.map(row=>row.faction)])
  const pool=Object.keys(clans).filter(f=>!taken.has(f))
  const bots=rows.map((row,i)=>{
    const faction=row.faction||pool.splice(Math.floor(random()*pool.length),1)[0]
    const name='AI '+(i+1)+' · '+clans[faction].name
    return {...row,name,bot:true,faction}
  })
  return [human,...bots]
}
