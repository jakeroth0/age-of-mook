// One shared script for the two clients. Run node scripts/deeds.mjs to
// refresh the Rust edition. Quotes belong to the fictional armies.
export const DEEDS={
  mooks:{
    title:'The boardwalk launch',
    bio:"Carter built a controller for the bagel ovens in Virginia Beach. Now he can ride his Penny board, catch the Eagles game and watch Star Trek while the next batch bakes.",
    age:'School stables open. The boardwalk patrol can train Star Riders.',
    goals:[
      {id:'graduate',title:'Fresh out of the oven',task:'Let a Military School finish training a free unit.',quote:"I left the oven on a timer. It baked a whole platoon."},
      {id:'burp',title:'Sound check',task:'Catch an enemy unit in Sonic Burp.',quote:"The stadium heard that one. We were playing away."},
      {id:'bagel',title:'Everything torpedo',task:'Fire a Bagel Bombard in Age III or later.',quote:"Captain, the shields are down. Toast both sides."}
    ]
  },
  burd:{
    title:'The Gulf patrol',
    bio:"Burd grew up in a military family. Between trips to the Florida coast and the rifle range, he codes fishing routes and builds Oil & Gas. His French cavalry drill starts with one good cast.",
    age:'Oil & Gas is pumping. Earn 1 AMD every 5 seconds.',
    goals:[
      {id:'hook',title:'One more cast',task:'Catch an enemy unit with Fish Hook.',quote:"I wrote a script for this. Still had to reel it in myself."},
      {id:'oil',title:'First well',task:'Advance to Age II to bring Oil & Gas online.',quote:"Found oil under my favorite fishing spot. Keep it off the map."},
      {id:'charge',title:'Surf and turf',task:'Land a charged Tide Knight hit. Rest 3 seconds to recharge.',quote:"Cast from shore. Set the hook. Send in the horses."}
    ]
  },
  mooch:{
    title:'The missing dinner',
    bio:"Hayden swears the buttered spaghetti left Chicago on time. His Field Agents are following a trail of crumbs to Philly. The Bears game starts in ten minutes and the Pride parade has the right of way.",
    age:'Markets are open. Send the caravan out before dinner.',
    goals:[
      {id:'pride',title:'Parade marshal',task:'Land a hit with a Pride Guard from the Barracks.',quote:"Clear the route. Our spears have streamers and we rehearsed this."},
      {id:'heist',title:'Food Bureau of Investigation',task:'Steal food with a camelCase rider. Hit a rival with food left.',quote:"Filed under missingDinner. Check the camel's saddlebags."},
      {id:'cookie',title:'Exhibit C',task:'Fire a cookie from the Cookie Maw.',quote:"We recovered the cookie. Most of it. We have the crumbs."}
    ]
  },
  salmon:{
    title:'Staying the night',
    bio:"Matt packed plain tortilla chips, a deck of pocket beasts and his glasses. The game-night donkey hauled the piano. Everyone knows what it means when the contacts come out.",
    age:'Glasses On. Piano Bards reach 7 tiles and Chipkin gain 20 HP.',
    goals:[
      {id:'music',title:'Soundtrack for a raid',task:'Fire a musical shot with a Piano Bard.',quote:"I can play this part with one hand. Pass the plain chips."},
      {id:'glasses',title:'Glasses On',task:'Advance to Age II for longer shots and tougher riders.',quote:"Contacts out. Glasses on. Tell the boys I'm staying over."},
      {id:'king',title:'Pocket heavyweight',task:'Land a hit with a Chipking in Age II or later.',quote:"One minute it's a Chipkin. The next it wants its own bag."}
    ]
  },
  husky:{
    title:'The trail spellbook',
    bio:"Jake shuffles a deck of spells by the fire. Three cards in hand, five mana left. Save it for the camera or throw an enchanted CD? The trail beasts vote for peanuts.",
    age:'Your mana cap rises to 6. The Town Center covers 7.5 tiles.',
    goals:[
      {id:'flash',title:'Group photo',task:'Catch an enemy unit or defense in Camera Flash.',quote:"Everyone blinked. Perfect."},
      {id:'climb',title:'On belay',task:'Strike a building with a Crag Pike for double damage.',quote:"Clip in. The shortest way through the gate is over it."},
      {id:'peanut',title:'Trail mix',task:'Fire a peanut and a boulder with Rockfall.',quote:"I drew a mountain. The squirrel insisted on the first shot."}
    ]
  },
  josh:{
    title:"Tony's building permit",
    bio:"A Hokie engineer and a Cavalier share a home where Tony, a tiny terrier, runs inspections. Josh draws his forts on a gaming laptop. The gardens are organic and the fellowship wears Pittsburgh black and gold.",
    age:'Train a Crag Titan now. Quakehorn wakes in Age III.',
    goals:[
      {id:'tony',title:'Site inspector',task:'Land a hit with Tony, your starting scout.',quote:"The inspector is six inches tall. He still found twelve violations."},
      {id:'coconut',title:'A very small cavalry',task:'Catch one of your Tony Pack riders in Coconut Charge.',quote:"Two coconut shells, four tiny paws and a very serious quest."},
      {id:'titan',title:'Seismic survey',task:'Train a Crag Titan at the Workshop and fire a shot.',quote:"The hillside stood up. I'm revising the foundation plan."}
    ]
  },
  davis:{
    title:'The dawn tee time',
    bio:"Davis runs Army ROTC drills before sunrise. At noon he trades his field pack for a golf bag. His cadets still argue over which takes more nerve, a live exercise or a four-foot putt.",
    age:'Train a Long Drive at the Workshop. Aim for a crowd.',
    goals:[
      {id:'practice',title:'First formation',task:'Train an Iron Archer at the Archery Range.',quote:"Count off in pairs. One holds the flag, one takes the shot."},
      {id:'birdie',title:'Birdie',task:'Catch an enemy in a volley of Fore!',quote:"I did yell fore. Ask anyone on the other fairway."},
      {id:'drive',title:'Longest drive',task:'Fire a shot with a Long Drive from the Workshop.',quote:"Three hundred yards, dead straight. Who put a wall there?"}
    ]
  }
}

// Each bit records a feat once per seat per match. No gameplay system
// reads the marks to determine payouts, visibility or victory.
const marks=Object.fromEntries(Object.entries(DEEDS).map(([key,book])=>
  [key,Object.fromEntries(book.goals.map((goal,i)=>[goal.id,1<<i]))]))
export function award(p,event){
  const bit=marks[p.faction]?.[event]
  if(bit)p.deeds=(p.deeds||0)|bit
}
