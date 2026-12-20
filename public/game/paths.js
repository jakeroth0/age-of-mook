// Browser edition. Keep one optional research project for each path.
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
  },
  burd:{
    2:pair(['Tide Stables','rider',3],['Angler Exchange','gold',13]),
    3:pair(['Gulf Armory','armor',2],['Drill Rig','gold',18]),
  },
  mooch:{
    2:pair(['Scholars Wing','speed',16],['Pantry Wing','food',16]),
    3:pair(['Caravan Wing','gold',16],['Camel Wing','rider',4]),
  },
  salmon:{
    2:pair(['Chorus Hall','speed',16],['Corn Mill','food',16]),
    3:pair(['Gilded Granary','gold',16],['Octave Range','archer',3]),
  },
  husky:{
    2:pair(['Cedar Shrine','food',14],['Summit Dojo','spear',3]),
    3:pair(['Terrace Manor','plates',2],['Highland Kiln','gold',18]),
  },
  josh:{
    2:pair(['Survey Lodge','gold',14],['Glen Bowyers','archer',2]),
    3:pair(['Hill Bastion','tower',6],['Terrace Fields','food',22]),
  },
  davis:{
    2:pair(['Drill Field','speed',16],['Mess Hall','food',16]),
    3:pair(['Yardage Book','archer',3],['Bunker School','plates',2]),
  }
}
function tech(name,building,age,food,gold,time,effect,value,requires){
  return {...bonus(name,effect,value),building,age,food,gold,time,requires}
}
export const RESEARCH={
  veteranSpear:tech('Veteran spears','barracks',2,80,40,135,'spear',2),
  veteranArcher:tech('Veteran bows','range',2,80,40,135,'archer',2),
  veteranRider:tech('Veteran riders','stable',2,90,50,150,'rider',3),
  torsion:tech('Torsion gears','workshop',3,140,100,200,'siege',8),
  forged:tech('Forged points','blacksmith',2,80,50,150,'melee',1),
  flights:tech('Barbed arrows','blacksmith',2,80,50,150,'ranged',1),
  rings:tech('Ring mail','blacksmith',2,80,50,150,'armor',1),
  padding:tech('Padded coats','blacksmith',2,80,50,150,'plates',1),
  husbandry:tech('Crop rotation','mill',2,80,50,140,'food',10),
  charter:tech('Trade charter','market',3,200,0,175,'gold',12)
}

// A second, elective project belongs to each path. The host building
// remains useful when another path wins, but the other project stays locked.
// Each row pairs its left and right projects in the same order as PATHS.
const legacies={
  mooks:[
    ['Pike drill','barracks','spear',2], ['Sesame harvest','mill','food',10],
    ['Long fuses','workshop','siege',5], ['Boardwalk toll','market','gold',14],
  ],
  burd:[
    ['Lance rests','stable','rider',2], ['Net casting','mill','food',10],
    ['Barded mounts','stable','plates',1], ['Deep seams','mine','gold',14],
  ],
  mooch:[
    ['Open archives','blacksmith','speed',9], ['Noodle presses','mill','food',10],
    ['Spice contracts','market','gold',14], ['High saddles','stable','rider',3],
  ],
  salmon:[
    ['Perfect pitch','range','archer',2], ['Second planting','mill','food',10],
    ['Grain tariffs','market','gold',14], ['Harmonic shot','range','archer',2],
  ],
  husky:[
    ['Highland trails','mill','food',10], ['Ascending cut','barracks','spear',2],
    ['Woven guard','barracks','armor',1], ['Split granite','mine','gold',16],
  ],
  josh:[
    ['Deep footings','mine','tower',3], ['Long shafts','range','archer',2],
    ['Stone dressing','mine','gold',16], ['Glen harvest','mill','food',16],
  ],
  davis:[
    ['Close order','barracks','spear',2], ['Field rations','mill','food',10],
    ['Wind reading','range','archer',2], ['Sand traps','mine','gold',16],
  ]
}
for(const [faction,entries] of Object.entries(legacies)){
  entries.forEach(([name,building,effect,value],i)=>{
    const age=2+Math.floor(i/2),branch=i%2
    const id=faction+'Path'+i
    const fee=age===2?65:110
    RESEARCH[id]={...tech(name,building,age,fee,fee,age*55,effect,value),faction,branch}
    PATHS[faction][age][branch].unlock=id
  })
}
