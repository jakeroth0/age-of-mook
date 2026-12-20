// Mirror the same public total on the HUD, final table and archived reports.
// Only the total and age are shown in a live match. Neither changes victory.
export function scoreBreakdown(p, r) {
  const earned=r.earned??(r.food+r.gold+r.trade+r.bonus+r.stolen)
  // p.buildings counts enemy buildings destroyed. The final r.razed counts losses.
  const military=10*(p.kills??r.kills)+30*p.buildings
  const economy=Math.floor(earned/10)
  const technology=50*(p.age-1)+15*r.upgrades
  const society=5*(p.pop??r.pop)+10*r.completed
  return {military,economy,technology,society,total:military+economy+technology+society}
}

export function playerScore(p, r) {
  return scoreBreakdown(p,r).total
}

export const scoreGuide='1 point per 10 resources earned, 5 per population, 10 per kill or building completed, 30 per building destroyed, 15 per technology and 50 per age advanced.'
