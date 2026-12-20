// Mirror the same public total on the HUD, final table and archived reports.
// Only the total and age are shown in a live match. Neither changes victory.
export function playerScore(p, r) {
  const earned=r.earned??(r.food+r.wood+r.gold+r.stone+r.trade+r.bonus+r.stolen)
  return Math.floor(earned/10)+5*(p.pop??r.pop)+10*(p.kills??r.kills)+
    30*p.buildings+50*(p.age-1)+15*r.upgrades+10*r.completed
}

export const scoreGuide='1 point per 10 resources earned, 5 per population, 10 per kill or building completed, 30 per building destroyed, 15 per technology and 50 per age advanced.'
