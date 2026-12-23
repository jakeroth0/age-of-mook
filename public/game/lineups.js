import {ARMIES} from './colors.js'
import {TYPES} from './sim.js'

// Clan titles and heraldry vary. All armies share the same unit classes.
export const clans={
  mooks:{
    name:'Mook Heron',role:'The Engineer',icon:'Waves',trait:'Bagel Ovens',sigil:'Cpu',accent:ARMIES.mooks,
    bio:'The Eagles fan from Virginia Beach rides a Penny board to the bakery. He wired the ovens with microcontrollers, watches Star Trek between batches and can stop an army with one burp.',
    economy:'Military Schools train free troops on a timer. Start with two in Age I and unlock one more per age, up to four.',
    age:'Schools can now train riders. Advance again to turn your catapults into Bagel Bombards.',
    featured:'scout',highlight:'Penny Scouts move 20% faster. Send one ahead to spot a group for Sonic Burp.',
    units:{
      bombard:['Bagel Bombard','Hurls a heavy bagel up to 10.5 tiles every 4.5 seconds.'],
      scout:['Penny Scout','Named for Heron’s Penny board, these outriders move 20% faster.'],
      spear:['Eagle Pike','The front line of the boardwalk patrol.'],
      archer:['Pulse Bow','Heron times each volley as precisely as his ovens.'],
      rider:['Star Rider','The mounted wing of Heron’s starship crew.']
    }
  },
  burd:{
    name:'Mook Burd',role:'The Angler',icon:'FishingHook',trait:'Fishing Script',sigil:'Fish',accent:ARMIES.burd,
    bio:'Raised in a military family, this Florida developer codes his fishing routes and builds Oil & Gas between casts. His drill of choice is a French cavalry charge behind a line of marksmen.',
    economy:'Mills and mining camps cost 40 food each. Tide Knights get a fresh charge after 3 seconds out of combat.',
    featured:'rider',highlight:'Tide Knights have 20 extra HP. Their next hit gains 7 damage after three seconds without attacking.',
    age:'Oil & Gas begins producing 1 AMD every 5 seconds.',
    units:{
      rider:['Tide Knight','Armored horse and lance. Starts charged with 20 extra HP. After 3 seconds without attacking, the next hit deals 7 extra damage.'],
      archer:['Marksman','A uniformed sharpshooter. Reel enemies into range with Fish Hook.']
    }
  },
  mooch:{
    name:'Mook Mooch',role:'The Raider',icon:'PawPrint',trait:'Snack Thief',sigil:'Drumstick',accent:ARMIES.mooch,
    bio:'A Chicago Bears fan runs a snack ring from Chicago to Philly. His secret agents locate the buttered noodles, the Pride Guard leads the parade, and a camelCase caravan disappears with everybody’s dinner.',
    economy:'Finish 3 buildings within 12 tiles of your Town Center for 10% faster production and research. At 6 buildings the bonus doubles.',
    featured:'rider',highlight:'Agents see 3 tiles farther. A camelCase rider can steal up to 5 food per hit.',
    units:{
      scout:['Field Agent','A nose for snacks lets these scouts see 3 tiles farther.'],
      spear:['Pride Guard','Leads the Pride parade and guards the caravan against cavalry.'],
      archer:['Prism Bow','A volley of arrows keeps the parade route clear.'],
      rider:['camelCase','Steals up to 5 food per hit and deals 50% more damage to riders.'],
      siege:['Cookie Maw','The gunners call each round a chocolate chip cookie.']
    }
  },
  salmon:{
    name:'Mook Salmon',role:'The Bard',icon:'Sparkles',trait:'Plain Chips',sigil:'Triangle',accent:ARMIES.salmon,
    bio:'This bard packs a piano, plain tortilla chips and a collection of tiny beasts on his trusty donkey. If he brought his glasses, the contacts are coming out and game night is going until sunrise.',
    economy:'Mills cost just 35 food. Use the savings to train long-range Piano Bards.',
    featured:'archer',highlight:'When the glasses go on in Age II, Piano Bards reach 7 tiles and Chipkin gain 20 HP.',
    age:'Glasses On gives Piano Bards 7 tiles of range. Chipkin evolve and gain 20 HP.',
    units:{
      archer:['Piano Bard','Looses arrows to the beat. Glasses On raises range from 5.6 to 7 tiles at Age II.'],
      rider:['Chipkin','The riders guard Salmon’s tortilla chips. They become Chipkings and gain 20 HP in Age II.'],
      evolved:['Chipking','Veteran Chipkin with 20 extra HP and first pick of the chips.']
    }
  },
  husky:{
    name:'Mook Husky',role:'The Warden',icon:'Camera',trait:'Peanut Ammo',sigil:'Bean',accent:ARMIES.husky,
    bio:'Husky brings a deck of spells to every game night. His mages tuck enchanted CDs between the cards, pack a camera and a climbing rope, and deal the first hand by the fire.',
    economy:'Each mill also houses 8 people. Your Town Center gains a tile of attack range each time you advance.',
    featured:'archer',highlight:'Open the spellbook with K. Train Planeswalkers at the Monastery in Age II. Camera Flash shares your mana.',
    units:{
      spear:['Crag Pike','Mountain infantry trained to breach walls. Deals double damage to buildings.'],
      archer:['Camp Mage','A spell from Husky’s deck gives each arrow 25% extra damage.'],
      rider:['Trail Beast','A mountain rider raised on the high passes.'],
      siege:['Rockfall','The gunners swear by Peanut Ammo. Deals 25% extra damage.']
    }
  },
  josh:{
    name:'Mook Josh',role:'The Builder',icon:'Mountain',trait:'Civil Engineering',sigil:'Hammer',accent:ARMIES.josh,
    bio:'A Hokie civil engineer with a Cavalier at home, Josh designs hill forts on a gaming laptop. His black-and-gold fellowship eats organic, rides to the clop of coconut shells and takes orders from Tony, a tiny terrier.',
    economy:'Watchtowers reach 1.5 tiles farther. Build houses behind them for a steady supply of Man Cakes.',
    featured:'scout',highlight:'Tony hits for 6 instead of 2. The pack runs 15% faster than normal riders with 15 fewer HP. Each finished house grows 0.5 food per second.',
    age:'Train a Crag Titan in the Workshop. In Age III, awaken Quakehorn to burn through clustered armies.',
    units:{
      worker:['Engineer','Josh’s field plans help crews finish new structures 25% faster.'],
      scout:['Tony','Named for the terrier in command. Hits for 6 instead of the usual 2.'],
      spear:['Vale Guard','The veteran infantry of Josh’s fellowship.'],
      archer:['Glen Ranger','A hooded marksman who can shoot from 6.6 tiles away.'],
      rider:['Tony Pack','The terrier’s cavalry moves 15% faster than other riders but has 15 fewer HP.'],
      siege:['Crag Titan','A reinforced carriage gives this siege engine 20 extra HP.']
    }
  },
  davis:{
    name:'Mook Davis',role:'The Captain',icon:'Flag',trait:'Range Cards',sigil:'Target',accent:ARMIES.davis,
    bio:'Davis leads Army ROTC drills at dawn and sinks a long putt on the golf course by noon. His cadets pack MREs, a compass and a spare nine iron. On his range cards every hill has a yardage and every bunker has a flag.',
    economy:'Cadets build 25% faster in landmark games. Put military production within 8 tiles of your Town Center or a landmark to earn up to 4 Medals every 10 seconds.',
    featured:'archer',highlight:'Range Cards give Iron Archers one extra tile of reach. Put Honor Guards in front to keep riders at bay.',
    age:'Complete both landmarks of an age to earn a promotion. The first pair speeds training. The second strengthens defenses and siege. Train a Long Drive at the Workshop.',
    units:{
      worker:['Cadet','Packs MREs for the march and raises the camp.'],
      scout:['Range Scout','Checks the wind and marks targets for the battery.'],
      spear:['Honor Guard','Holds the line with a ceremonial pike.'],
      archer:['Iron Archer','Uses a range card to hit targets up to 6.6 tiles away.'],
      rider:['Fairway Rider','Sweeps the rough to catch isolated bowmen.'],
      siege:['Long Drive','Launches a giant golf ball at the enemy line.'],
      monk:['Chaplain','Leads the dawn service before the first tee time.'],
      trader:['Quartermaster','Runs the supply route between camps.']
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
  planeswalker:'Fires arcane bolts. After striking a nearby enemy, blinks back two tiles if the path is clear. Blink recovers in 12 seconds.',
  worker:'Gathers resources, builds structures and repairs damaged buildings.',
  monk:'Bring Bud Light cans to your monastery or Town Center for steady income.',
  scout:'Reveals hidden ground.',
  trader:'Right-click a scouted trade post or allied market at least 6 tiles away. Longer routes pay more on each return.',
  spear:'Counters riders in close combat.',
  archer:'Counters spearmen from range.',
  rider:'Fast cavalry. Counters archers and exposed siege.',
  guard:'Heavy infantry with 3 melee and 3 ranged armor, 4 of each in Age III. Beats spearmen and shrugs off arrows. Watch for crossbows.',
  crossbow:'Piercing bolts deal 13 extra damage against guards and Quakehorn. Keep them away from riders.',
  behemoth:'One per player. Faultfire hits up to five enemies and deals double damage to buildings. Protect against riders and crossbows.',
  ram:'Attacks buildings only, at close range. Starts with 6 ranged armor. Protect it from melee troops.',
  siege:'Hits structures hard and damages nearby enemies. Use spearmen to screen it from riders.'
}
export function unitTip(faction,type,age=1){
  const here=skin(faction,type,age)
  return (here?here[1]+' ':'')+(duties[type]||'')
}
