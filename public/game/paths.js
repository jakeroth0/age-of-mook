// The browser and Windows builds use the same balance and display copy.
// Effects accumulate once per completed project. Resource rates are per 10s.
const labels = {
  speed: 'faster training and research', spear:'spearman damage', melee:'melee damage',
  rider:'rider damage', archer:'archer damage', ranged:'ranged damage',
  siege:'siege damage', tower:'defense damage', armor:'melee armor', plates:'ranged armor'
}
function bonus(name,effect,value){
  const desc = effect==='speed' ? value+'% '+labels.speed :
    labels[effect] ? '+'+value+' '+labels[effect] : '+'+value+' '+effect+' every 10s'
  return {name,effect,value,desc}
}
const pair=(a,b)=>[bonus(...a),bonus(...b)]
export const PATHS={
  mooks:{
    2:pair(['Drill Academy','speed',16],['Bagel Guild','food',16]),
    3:pair(['Brass Foundry','siege',8],['Boardwalk Mint','gold',16]),
    4:pair(['Starship Arsenal','siege',13],['Eagle Cadets','speed',30])
  },
  burd:{
    2:pair(['Tide Stables','rider',3],['Angler Exchange','gold',13]),
    3:pair(['Gulf Armory','armor',2],['Drill Rig','gold',18]),
    4:pair(['Lancer Hall','rider',6],['Marksman Lodge','archer',4])
  },
  mooch:{
    2:pair(['Scholars Wing','speed',16],['Pantry Wing','food',16]),
    3:pair(['Caravan Wing','gold',16],['Camel Wing','rider',4]),
    4:pair(['Guard Wing','armor',3],['Raider Wing','melee',5])
  },
  salmon:{
    2:pair(['Chorus Hall','speed',16],['Corn Mill','food',16]),
    3:pair(['Gilded Granary','gold',16],['Octave Range','archer',3]),
    4:pair(['Grand Organ','archer',5],['Concert Keep','tower',10])
  },
  husky:{
    2:pair(['Cedar Shrine','wood',14],['Summit Dojo','spear',3]),
    3:pair(['Terrace Manor','plates',2],['Highland Kiln','stone',18]),
    4:pair(['Peak Citadel','tower',10],['Thunder Temple','siege',13])
  },
  josh:{
    2:pair(['Survey Lodge','stone',14],['Glen Bowyers','archer',2]),
    3:pair(['Hill Bastion','tower',6],['Terrace Fields','food',22]),
    4:pair(['Vale Fortress','tower',10],['Ranger Guild','speed',30])
  },
  davis:{
    2:pair(['Drill Field','speed',16],['Mess Hall','food',16]),
    3:pair(['Yardage Book','archer',3],['Bunker School','plates',2]),
    4:pair(['Driving Range','siege',13],['Parade Ground','melee',5])
  }
}
function tech(name,building,age,food,wood,gold,time,effect,value,requires){
  return {...bonus(name,effect,value),building,age,food,wood,gold,time,requires}
}
export const RESEARCH={
  veteranSpear:tech('Veteran spears','barracks',2,80,0,40,135,'spear',2),
  veteranArcher:tech('Veteran bows','range',2,0,80,40,135,'archer',2),
  veteranRider:tech('Veteran riders','stable',2,90,0,50,150,'rider',3),
  eliteSpear:tech('Elite spears','barracks',3,150,0,90,200,'spear',3,'veteranSpear'),
  eliteArcher:tech('Elite bows','range',3,0,150,90,200,'archer',3,'veteranArcher'),
  eliteRider:tech('Elite riders','stable',3,170,0,100,210,'rider',4,'veteranRider'),
  torsion:tech('Torsion gears','workshop',3,0,140,100,200,'siege',8),
  forged:tech('Forged points','blacksmith',2,80,0,50,150,'melee',1),
  flights:tech('Barbed arrows','blacksmith',2,0,80,50,150,'ranged',1),
  rings:tech('Ring mail','blacksmith',2,80,0,50,150,'armor',1),
  padding:tech('Padded coats','blacksmith',2,0,80,50,150,'plates',1),
  tempered:tech('Tempered steel','blacksmith',3,130,0,95,210,'melee',2,'forged'),
  bodkins:tech('Bodkin points','blacksmith',3,0,130,95,210,'ranged',2,'flights'),
  scales:tech('Scale mail','blacksmith',3,130,0,95,210,'armor',2,'rings'),
  shields:tech('Tower shields','blacksmith',3,0,130,95,210,'plates',2,'padding'),
  drilling:tech('Field drills','university',4,220,0,180,260,'speed',20),
  batteries:tech('Siege calculus','university',4,0,220,180,260,'siege',10),
  ballistics:tech('Ballistics','university',4,0,225,180,260,'tower',6),
  husbandry:tech('Crop rotation','mill',2,0,80,50,140,'food',10),
  saws:tech('Bow saws','lumber',2,70,0,50,140,'wood',10),
  quarrying:tech('Wedge splitting','mine',2,60,60,0,140,'stone',10),
  charter:tech('Trade charter','market',3,100,100,0,175,'gold',12)
}

// A second, elective project belongs to each path. The host building
// remains useful when another path wins, but the other project stays locked.
// Each row pairs its left and right projects in the same order as PATHS.
const legacies={
  mooks:[
    ['Pike drill','barracks','spear',2], ['Sesame harvest','mill','food',10],
    ['Long fuses','workshop','siege',5], ['Boardwalk toll','market','gold',14],
    ['Heavy carriages','workshop','siege',8], ['Cadet armor','barracks','plates',2]
  ],
  burd:[
    ['Lance rests','stable','rider',2], ['Net casting','mill','food',10],
    ['Barded mounts','stable','plates',1], ['Deep seams','mine','gold',14],
    ['Breaker charge','stable','rider',4], ['Crosswind drill','range','archer',3]
  ],
  mooch:[
    ['Open archives','lumber','speed',9], ['Noodle presses','mill','food',10],
    ['Spice contracts','market','gold',14], ['High saddles','stable','rider',3],
    ['Pride formation','barracks','spear',4], ['Fast caravans','market','speed',16]
  ],
  salmon:[
    ['Perfect pitch','range','archer',2], ['Second planting','mill','food',10],
    ['Grain tariffs','market','gold',14], ['Harmonic shot','range','archer',2],
    ['Encore','range','speed',18], ['Reinforced piers','mine','stone',22]
  ],
  husky:[
    ['Highland trails','lumber','wood',10], ['Ascending cut','barracks','spear',2],
    ['Woven guard','barracks','armor',1], ['Split granite','mine','stone',16],
    ['Crest batteries','workshop','tower',7], ['Blasting powder','workshop','siege',8]
  ],
  josh:[
    ['Deep footings','mine','tower',3], ['Long shafts','range','archer',2],
    ['Stone dressing','mine','stone',16], ['Glen harvest','mill','food',16],
    ['Keep engines','workshop','tower',6], ['Hidden volleys','range','archer',3]
  ],
  davis:[
    ['Close order','barracks','spear',2], ['Field rations','mill','food',10],
    ['Wind reading','range','archer',2], ['Sand traps','mine','stone',16],
    ['Club fitting','workshop','siege',8], ['Color guard','barracks','armor',2]
  ]
}
for(const [faction,entries] of Object.entries(legacies)){
  entries.forEach(([name,building,effect,value],i)=>{
    const age=2+Math.floor(i/2),branch=i%2
    const id=faction+'Path'+i
    const fee=age===2?65:age===3?110:160
    RESEARCH[id]={...tech(name,building,age,fee,0,fee,age*55,effect,value),faction,branch}
    PATHS[faction][age][branch].unlock=id
  })
}
