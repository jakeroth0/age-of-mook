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
