import {ARMIES} from './colors.js'
import {TYPES} from './sim.js'

// The unit class stays the same across all six armies, so a Camel, a Knight
// and a Donkey all share the same cavalry counter. Keep the role visible.
export const clans={
  mooks:{
    name:'Mook Heron',role:'The Engineer',icon:'Waves',trait:'Bagel Ovens',sigil:'Cpu',accent:ARMIES.mooks,
    bio:'The Eagles fan from Virginia Beach rides a Penny board to the bakery. He wired the ovens with microcontrollers, watches Star Trek between batches and can stop an army with one burp.',
    economy:'Military Schools train free troops on a timer. Build 2 in Age I, 3 in Age II and 4 in Age III.',
    age:'Schools can now train riders. Advance again to turn your catapults into Bagel Bombards.',
    featured:'scout',highlight:'Penny Scouts move 20% faster. Send one ahead to spot a group for Sonic Burp.',
    units:{
      bombard:['Bagel Bombard','Hurls a heavy bagel up to 10.5 tiles every 4.5 seconds.'],
      scout:['Penny Scout','Scouts on a Penny board move 20% faster.'],
      spear:['Eagle Pike','The front line of the boardwalk patrol.'],
      archer:['Pulse Bow','A tiny microcontroller times each pulse.'],
      rider:['Star Rider','The mounted wing of the starship crew.']
    }
  },
  burd:{
    name:'Mook Burd',role:'The Angler',icon:'FishingHook',trait:'Fishing Script',sigil:'Fish',accent:ARMIES.burd,
    bio:'Raised in a military family, this Florida developer codes his fishing routes and builds Oil & Gas between casts. His drill of choice is a French cavalry charge behind a line of marksmen.',
    economy:'Mills, mining camps and lumber camps cost 40 wood each. Tide Knights get a fresh charge after 3 seconds out of combat.',
    featured:'rider',highlight:'Tide Knights have 20 extra HP. Their next hit gains 10 damage after three seconds without attacking.',
    age:'Oil & Gas begins producing 1 AMD every 5 seconds.',
    units:{
      rider:['Tide Knight','Armored horse and lance. Starts charged with 20 extra HP. After 3 seconds without attacking, the next hit deals 10 extra damage.'],
      archer:['Marksman','A uniformed sharpshooter. Reel enemies into range with Fish Hook.']
    }
  },
  mooch:{
    name:'Mook Mooch',role:'The Raider',icon:'PawPrint',trait:'Snack Thief',sigil:'Drumstick',accent:ARMIES.mooch,
    bio:'A Chicago Bears fan runs a snack ring from Chicago to Philly. His secret agents locate the buttered noodles, the Pride Guard leads the parade, and a camelCase caravan disappears with everybody’s dinner.',
    economy:'Finish 3 buildings within 12 tiles of your Town Center for 10% faster production and research. At 6 buildings the bonus doubles.',
    featured:'rider',highlight:'Agents see 3 tiles farther. A camelCase rider can steal up to 6 food per hit.',
    units:{
      scout:['Field Agent','Suit, shades and a nose for snacks. Scouts 3 tiles farther.'],
      spear:['Pride Guard','Rainbow pennants mark the first rank of the Pride parade.'],
      archer:['Prism Bow','Plumed archers keep the parade route clear.'],
      rider:['camelCase','Steals up to 6 food per hit and deals 50% more damage to riders.'],
      siege:['Cookie Maw','A hungry siege engine that flings giant chocolate chip cookies.']
    }
  },
  salmon:{
    name:'Mook Salmon',role:'The Bard',icon:'Sparkles',trait:'Plain Chips',sigil:'Triangle',accent:ARMIES.salmon,
    bio:'This bard packs a piano, plain tortilla chips and a collection of tiny beasts on his trusty donkey. If he brought his glasses, the contacts are coming out and game night is going until sunrise.',
    economy:'Mills cost just 35 wood. Use the savings to train long-range Piano Bards.',
    featured:'archer',highlight:'In Age II the glasses go on. Piano Bards reach 7 tiles and the donkey’s little companion evolves.',
    age:'Glasses On gives Piano Bards 7 tiles of range. Chipkin evolve and gain 20 HP.',
    units:{
      archer:['Piano Bard','Fights with piano notes. Glasses On raises range from 5.6 to 7 tiles at Age II.'],
      rider:['Chipkin','A chip-loving creature and its trusty donkey. Evolves into Chipking for 20 extra HP at Age II.'],
      evolved:['Chipking','The evolved form of Chipkin has 20 extra HP and rides the same faithful donkey.']
    }
  },
  husky:{
    name:'Mook Husky',role:'The Mage',icon:'Camera',trait:'Peanut Ammo',sigil:'Bean',accent:ARMIES.husky,
    bio:'A climbing rope, a camera and a deck of spells share one backpack. Around the campfire, the mages enchant spare CDs and trade peanuts with the creatures that guard the trail.',
    economy:'Each mill also houses 8 people. Your Town Center gains a tile of attack range each time you advance.',
    featured:'spear',highlight:'Crag Pikes use climbing gear to deal double damage to buildings. Camp Mages cast spells from their cards.',
    units:{
      spear:['Crag Pike','Hooks carabiners into walls for double damage against buildings.'],
      archer:['Camp Mage','Draws a spell card and hurls an enchanted CD with peanut magic for 25% extra damage.'],
      rider:['Trail Beast','A magical mount summoned at the campsite.'],
      siege:['Rockfall','Launches boulders and peanuts from the climbing crag for 25% extra damage.']
    }
  },
  josh:{
    name:'Mook Josh',role:'The Builder',icon:'Mountain',trait:'Civil Engineering',sigil:'Hammer',accent:ARMIES.josh,
    bio:'A Hokie civil engineer with a Cavalier at home, Josh designs hill forts on a gaming laptop. His black-and-gold fellowship eats organic, rides to the clop of coconut shells and takes orders from Tony, a tiny terrier.',
    economy:'Watchtowers reach 1.5 tiles farther. Build houses behind them for a steady supply of Man Cakes.',
    featured:'scout',highlight:'Tony hits for 10 instead of 6. The pack runs 15% faster than normal riders with 18 fewer HP. Each finished house grows 0.5 food per second.',
    age:'Train a Crag Titan in the workshop. This living siege engine has 20 extra HP.',
    units:{
      worker:['Engineer','Builds from a field laptop. Finishes new structures 25% faster.'],
      scout:['Tony','Tiny paws, big bite. Hits for 10 instead of the usual 6.'],
      spear:['Vale Guard','A halberd knight from the black-and-gold fellowship.'],
      archer:['Glen Ranger','A hooded marksman who can shoot from 6.6 tiles away.'],
      rider:['Tony Pack','Three tiny terriers move as one. Runs 15% faster than a rider but has 18 less HP.'],
      siege:['Crag Titan','An ancient stone beast flings molten rock over defenses. Has 20 extra HP.']
    }
  }
}
export function skin(faction,type,age=1){
  if(faction==='mooks' && age>=3 && type==='siege')return clans.mooks.units.bombard
  const key=faction==='salmon'&&age>=2&&type==='rider'?'evolved':type
  return clans[faction]?.units[key]
}
export function unitName(faction,type,age=1){
  return skin(faction,type,age)?.[0]||TYPES[type].name
}
export const duties={
  worker:'Gathers resources, builds structures and repairs damaged buildings.',
  monk:'Bring Bud Light cans to your monastery or Town Center for steady income.',
  scout:'Reveals hidden ground.',
  trader:'Right-click a scouted trade post or allied market at least 6 tiles away. Longer routes pay more on each return.',
  spear:'Counters riders in close combat.',
  archer:'Counters spearmen from range.',
  rider:'Fast cavalry. Counters archers and exposed siege.',
  siege:'Hits structures hard and damages nearby enemies. Use spearmen to screen it from riders.'
}
export function unitTip(faction,type,age=1){
  const here=skin(faction,type,age)
  return (here?here[1]+' ':'')+(duties[type]||'')
}
