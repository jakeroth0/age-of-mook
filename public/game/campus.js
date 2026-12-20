import {wildHarvest} from './harvest.js'

// Scaled for 2–6 bases. Coordinates are original play spaces inspired by the
// terrain of Virginia Tech, not a surveyed street map. No scenery buildings.
// Roads, paths, and tree clearances share geometry with the atlas and minimap.
export const campusIds=['campus','pond','woods']
export const isCampus=map=>campusIds.includes(map)
export const places={
  campus:{name:'Drillfield',tag:'Open center',desc:'Take the oval or flank along Duck Pond. Gold lies just outside the tree line.',focus:[43,38],labels:[['Drillfield',43,38],['Duck Pond',15,43],['Alumni Mall',62,23],['Stadium Woods',62,57]]},
  pond:{name:'Duck Pond',tag:'Three crossings',desc:'Hold the narrow central crossing or send riders around the two outer bridges.',focus:[40,40],labels:[['Lower pond',24,43],['Upper pond',55,37],['Stroubles Creek',70,41]]},
  woods:{name:'Stadium Woods',tag:'Forest ambush',desc:'Fight through the trails or harvest the dense oaks to open a shortcut. Gold is tucked between the trees.',focus:[43,40],labels:[['Stadium Woods',48,40],['Practice fields',16,42],['Oak trail',65,24]]}
}
// Sides of the Drillfield run along the main axis of campus.
const cs=.940, sn=-.341
export function ovalPoint(a,rx=16.4,ry=8.8){
  const u=rx*Math.cos(a),v=ry*Math.sin(a)
  return [43+cs*u-sn*v,38+sn*u+cs*v]
}
export function fieldRadius(x,y){
  const u=x-43,v=y-38
  return ((u*cs+v*sn)/16.4)**2+((v*cs-u*sn)/8.8)**2
}
const ring=Array.from({length:81},(_,i)=>ovalPoint(i*Math.PI/40))
const join=(a,b)=>[ring[a],ring[b]]
// Lines in tile units. The wider routes are modern promenades, intersected
// by narrower stone paths. Crossing and water coordinates are paired.
export const routes={
  campus:{
    roads:[
      ring,[[3,9],[18,16],[27,22],[41,23],[59,19],[78,10]],
      [[0,30],[12,31],[22,29],[27,31],ring[47]],
      [[23,15],[26,23],[26,30],[25,37],[27,46],[27,56],[32,65],[34,80]],
      [[1,51],[16,52],[27,56],[43,55],[57,52],[68,46],[80,43]],
      [ring[74],[63,25],[77,19]], [ring[3],[65,34],[80,32]],
      [[64,15],[63,25],[65,34],[68,46],[73,59],[76,78]],
      [ring[16],[51,49],[57,52],[56,60],[55,79]],
      [[6,80],[12,68],[16,52],[24,46],ring[33]]],
    trails:[join(39,1),join(46,11),join(54,21),join(63,27),join(72,33),join(50,28),join(68,13),
      [[12,12],[18,16],[20,25],[26,30],ring[44]],[ring[57],[39,23],[39,12],[41,0]],
      [[67,12],[59,19],ring[68]],[[67,67],[62,57],[58,47],ring[9]],[[39,67],[43,55],ring[23]],
      [[4,38],[9,35],[19,34],[25,37]],[[7,52],[12,50],[18,47],[23,45],[27,46]],
      [[13,31],[13,35]],[[32,65],[39,67],[55,65],[67,67],[78,70]],[[64,25],[74,27],[80,29]]]
  },
  pond:{
    roads:[
      [[0,21],[15,24],[32,23],[48,18],[67,16],[80,16]],
      [[0,59],[12,58],[27,60],[43,59],[61,55],[74,53],[80,54]],
      [[4,0],[7,12],[7,26],[6.5,36],[6.5,50],[12,58],[12,68],[19,80]],
      [[77,0],[74,19],[73.5,31],[73.5,45],[74,53],[70,67],[73,80]]],
    trails:[
      [[12,12],[15,24],[13,32],[10,40],[9,48],[15,55],[27,60]],
      [[39,12],[32,23],[20,29],[13,32]],[[20,29],[27,28],[35,30],[40,34],[40,46],[42,52],[43,59],[39,67],[38,80]],
      [[67,12],[52,22],[44,25],[40,34]],[[44,25],[52,23],[63,24],[69,29],[73.5,31]],
      [[73.5,45],[67,47],[60,51],[50,52],[42,52],[34,52],[25,56],[15,55]],
      [[67,67],[61,55],[60,51]],[[6.5,36],[13,32]],[[6.5,50],[9,48]],[[52,22],[48,18]],[[34,52],[30,60],[25,72]]]
  },
  woods:{
    roads:[[[0,19],[17,22],[31,20],[47,18],[64,19],[80,24]],
      [[0,60],[18,56],[32,59],[48,62],[67,60],[80,55]],
      [[7,1],[12,12],[17,22],[23,30],[24,41],[21,49],[18,56],[12,67],[9,80]],
      [[74,3],[70,18],[68,28],[71,42],[76,58],[75,80]]],
    trails:[[[39,0],[39,12],[47,18],[51,26],[48,32],[42,39],[41,48],[39,57],[39,67],[41,79]],
      [[67,12],[64,19],[60,25],[59,31],[55,35],[42,39],[34,45],[21,49],[6,51]],
      [[67,67],[67,60],[62,50],[52,44],[42,39],[31,34],[23,30],[12,32],[0,30]],
      [[31,20],[33,25],[31,34],[26,39],[24,41]],
      [[48,62],[52,55],[51,49],[52,44],[55,35],[68,28]],
      [[34,45],[34,54],[32,59]],[[62,50],[71,42]],[[21,49],[29,52],[34,54]],[[0,43],[24,41]]]
  }
}
const inside=(x,y,cx,cy,a,b)=>((x-cx)/a)**2+((y-cy)/b)**2<=1
export function campusTile(map,x,y){
  const a=x+.5,b=y+.5
  if(map==='campus'){
    // Eastern branch and larger western lobe separated by a stone walk.
    if(x<9&&y>=42&&y<=44)return x===4||x===5?'bridge':'water'
    if(x>=16&&x<=17&&y>=40&&y<=43)return 'bridge'
    if((x<16&&(inside(a,b,12,43,5.7,5.65)||inside(a,b,11,40,3.4,3.4)))||
       (x>17&&(inside(a,b,20.4,40.6,3.7,3.6)||inside(a,b,22,39,2.6,2.2))))return 'water'
  }
  if(map==='pond'){
    if(x<12&&y>=41&&y<=44)return x>=5&&x<=7?'bridge':'water'
    if(x>=68&&y>=35&&y<=38)return x>=72&&x<=74?'bridge':'water'
    if(x>=38&&x<=41&&y>=37&&y<=42)return 'bridge'
    if((x<38&&(inside(a,b,24,42.5,13.9,10.2)||inside(a,b,28,38,8,7.7)||inside(a,b,19,48,6.5,5.5)||inside(a,b,34,40,6,4.65)))||
       (x>41&&(inside(a,b,54,37,14,10.7)||inside(a,b,47,40,7,7)||inside(a,b,60,33,7,6)||inside(a,b,66,37.5,5,5))))return 'water'
  }
  return 'grass'
}
function segment(x,y,p,q){
  const a=x-p[0],b=y-p[1],c=q[0]-p[0],d=q[1]-p[1]
  const f=Math.max(0,Math.min(1,(a*c+b*d)/(c*c+d*d||1)))
  return (a-c*f)**2+(b-d*f)**2
}
const distanceCache=new Map()
function nearLane(map,x,y){
  let grid=distanceCache.get(map)
  if(!grid){
    grid=new Uint8Array(6400)
    for(const kind of ['roads','trails']){
      const w=kind==='roads'?1.35:.82
      for(const lane of routes[map][kind])for(let i=1;i<lane.length;i++){
        const p=lane[i-1],q=lane[i]
        for(let a=Math.max(0,Math.floor(Math.min(p[0],q[0])-w));a<=Math.min(79,Math.ceil(Math.max(p[0],q[0])+w));a++){
          for(let b=Math.max(0,Math.floor(Math.min(p[1],q[1])-w));b<=Math.min(79,Math.ceil(Math.max(p[1],q[1])+w));b++){
            if(segment(a+.5,b+.5,p,q)<w*w)grid[a+b*80]=1
          }
        }
      }
    }
    distanceCache.set(map,grid)
  }
  return grid[x+y*80]
}
export function campusResources(map,seed,starts){
  let n=(seed^0x51ba11ce)>>>0
  const rand=()=> (n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296
  const result=[],used=new Set()
  function put(type,a,b,amount,tree,solid=false,forced=false){
    const x=Math.floor(a),y=Math.floor(b),k=x+80*y
    if(x<1||y<1||x>=79||y>=79||used.has(k)||campusTile(map,x,y)!=='grass')return
    if(!forced&&nearLane(map,x,y))return
    if(starts.some(p=>(p.x-x-.5)**2+(p.y-y-.5)**2<99))return
    if(map==='campus'&&fieldRadius(x+.5,y+.5)<1.19)return
    if(map==='woods'&&x>6&&x<20&&y>31&&y<48)return
    const item={type,x:x+.5,y:y+.5,amount}
    if(tree)item.tree=tree
    if(solid)item.solid=true
    result.push(item);used.add(k)
    return true
  }
  const grove=()=>rand()<.16?'autumn':rand()<.49?'oak':'elm'
  if(map==='campus'){
    // Leave long sight lines inside the oval and plant its tree border.
    for(let i=0;i<46;i++){
      const [x,y]=ovalPoint(i*Math.PI/23,18.25,10.65)
      put('wood',x,y,240,i%6===2?'autumn':i%3===0?'elm':'oak')
    }
    for(const side of [-1,1])for(let j=0;j<9;j++){
      put('wood',61+j*2,25.8-j*.85+side*1.85,240,j%5===2?'autumn':'elm')
    }
  }
  if(map==='woods'){
    // A tree line is one tile deep. A worker can cut a single tree for a
    // shortcut. Deliberate breaks follow the pedestrian trails.
    for(const y of [27,32,38,45,51,55])for(let x=23;x<68;x++){
      if((x*3+y)%23===0||nearLane(map,x,y))continue
      const shift=Math.floor((x-21)/9)%2
      put('wood',x,y+shift,42,(x+y)%7===0?'autumn':'oak',true)
    }
    for(let i=0;i<100;i++)put('wood',24+rand()*43,25+rand()*30,220,grove())
  }
  const deposits=map==='campus'?[[30,26],[40,26],[55,21],[34,52],[55,48],[61,41],[16,33],[20,50]]:
    map==='pond'?[[33,32],[46,48],[9,35],[10,51],[70,30],[70,47],[33,51],[45,28]]:
    [[25,29],[50,30],[43,34],[46,42],[34,41],[29,48],[55,53],[62,42]]
  for(const [x,y] of deposits)for(let j=0;j<3;j++)put('gold',x+j%2,y+(j>>1),1150)
  for(const [type,bunches,size,amount] of [['gold',10,3,1100],['food',22,4,650],['wood',32,12,245]]){
    for(let i=0;i<bunches;i++){
      const a=rand()*73+3,b=rand()*73+3
      for(let j=0;j<size;j++)put(type,a+rand()*4-2,b+rand()*4-2,amount,type==='wood'?grove():undefined)
    }
  }
  wildHarvest(put)
  return result
}
