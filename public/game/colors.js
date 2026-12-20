// This is the complete wire palette. Keep the order in sync with the native
// skirmish palette so both editions use the same fallback for a claimed color.
export const ARMIES=Object.freeze({
  mooks:'#a3e635', burd:'#183b78', mooch:'#f58224',
  salmon:'#14b8a6', husky:'#f472b6', josh:'#974be3', davis:'#dc3545'
})
export const PALETTE=Object.freeze(Object.values(ARMIES))
const labels=['Lime green','Navy blue','Orange','Teal','Pink','Purple','Scarlet']
export const defaultColor=faction=>Object.hasOwn(ARMIES,faction)?ARMIES[faction]:ARMIES.mooks
export const colorName=color=>labels[PALETTE.indexOf(color)]

// Reserve explicit picks before defaults. Do not let a duplicate clan or a
// displaced player take a later player's default just because they joined first.
// Color is purely cosmetic. This function never consumes any simulation RNG.
export function resolveColors(players){
  const available=new Set(PALETTE)
  const colors=players.map(p=>available.delete(p.color)?p.color:null)
  players.forEach(({faction},i)=>{
    const color=defaultColor(faction)
    if(!colors[i] && available.delete(color))colors[i]=color
  })
  const free=available.values()
  return colors.map(color=>color||free.next().value)
}

// A renderer caches terrain by game identity. Give each viewer one stable
// display object, inheriting the live match without modifying its players.
// Only pass this view to drawing code, never to simulation or replay storage.
const views=new WeakMap()
function viewFor(g,pid){
  let seats=views.get(g)
  if(!seats){seats=new Map();views.set(g,seats)}
  if(!seats.has(pid)){
    const state={byTeam:false}
    const team=g.format==='ffa'?null:g.players[pid].team
    const players=g.players.map((player,id)=>{
      const tint=id===pid?'#4099ff':team!=null&&team===player.team?'#ffd344':'#f04451'
      return Object.create(player,{color:{get:()=>state.byTeam?tint:player.color}})
    })
    state.game=Object.create(g,{players:{value:players}})
    seats.set(pid,state)
  }
  return seats.get(pid)
}
export const colorView=(g,pid)=>viewFor(g,pid).game
export function toggleTeamColors(g,pid){
  const state=viewFor(g,pid)
  state.byTeam=!state.byTeam
  return state.byTeam
}
