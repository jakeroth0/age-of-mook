// Array positions are the on-wire spell IDs. Keep them stable between releases.
// Run node scripts/cards.mjs after altering a name, rule or cost.
export const CARDS = [
  {name:'Ember Disc', school:'Ember', cost:4, radius:3.5, limit:5, value:24, duration:0,
   desc:'Deal 24 damage to up to 5 enemy units.'},
  {name:'Campfire', school:'Grove', cost:3, radius:4, limit:5, value:24, duration:0,
   desc:'Heal up to 5 wounded friendly units for 24 HP each.'},
  {name:'Ice Snare', school:'Frost', cost:3, radius:3, limit:4, value:0, duration:20,
   desc:'Stun up to 4 enemy units for 2 seconds.'},
  {name:'Trail Rush', school:'Grove', cost:2, radius:4, limit:5, value:35, duration:60,
   desc:'Give up to 5 friendly units 35% more speed for 6s.'},
  {name:'Fault Line', school:'Ember', cost:4, radius:2.5, limit:1, value:95, duration:0,
   desc:'Deal 95 to one enemy siege unit, tower or castle.'},
  {name:'Stonebark', school:'Frost', cost:3, radius:3.5, limit:4, value:18, duration:70,
   desc:'Shield up to 4 friendly units for 18 HP each for 7s.'}
]
