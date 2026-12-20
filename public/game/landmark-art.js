// Each hall keeps its clan's painted masonry, scale and fabric mask. A
// stepped court, flanking towers and heraldic belfry identify the age path.
import {drawStandard} from './standards.js'

export const landmarkSizes={
  landmark2a:[168,116,82],landmark2b:[168,116,82],
  landmark3a:[168,126,82],landmark3b:[168,126,82],
  landmark4a:[168,136,82],landmark4b:[168,136,82]
}
// In PATHS order, left and right for each age. The profile is cosmetic.
// An armory can use a forge's painted walls without inheriting its orders.
const halls={
  mooks: ['barracks','market','workshop','university','castle','monastery'],
  burd:  ['stable','market','blacksmith','workshop','castle','range'],
  mooch: ['university','market','workshop','stable','castle','barracks'],
  salmon:['monastery','mill','market','range','university','castle'],
  husky: ['monastery','barracks','university','blacksmith','castle','workshop'],
  josh:  ['workshop','range','barracks','market','castle','university'],
  davis: ['barracks','market','university','blacksmith','range','castle']
}
const dimensions={
  barracks:[124,87],market:[110,89],workshop:[120,94],university:[124,111],
  castle:[157,131],monastery:[104,116],stable:[120,86],blacksmith:[101,86],
  range:[115,85],mill:[56,62]
}
const ink='#392721',gold='#e7ac4a',pale='#fff1bc',bronze='#94551f'
function path(c,points){
  c.beginPath();c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
}
function shape(c,fill,...points){
  path(c,points);c.closePath();c.fillStyle=fill;c.fill()
}
function line(c,stroke,width,...points){
  path(c,points);c.strokeStyle=stroke;c.lineWidth=width;c.stroke()
}
function dot(c,x,y,r,fill){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill()
}

function court(c){
  shape(c,'#241a1577',-84,2,0,-28,84,2,84,8,0,35,-84,8)
  shape(c,'#926347',-81,0,0,21,80,0,80,7,0,32,-81,7)
  shape(c,'#583b30',0,21,80,0,80,7,0,32)
  shape(c,'#c5a77f',-81,-2,0,-29,80,-2,0,25)
  line(c,'#f0ce95',2,-81,-1,0,26,80,-1)
  for(const d of [-1,1])for(let i=1;i<7;i++){
    const x=i*11.5*d,y=27-3.9*i
    line(c,'#4d342b8a',1.2,x,y,x,y+5)
    line(c,'#ffe2a560',1,x+1,y,x+1,y+4)
  }
  for(let k=0;k<4;k++){
    const x=13+2*k,y=18+4*k
    shape(c,'#826045',-x,y,x,y,x,y+4,-x,y+4)
    shape(c,'#e5c18d',-x+2,y-3,x-2,y-3,x,y,-x,y)
    line(c,pale,.8,-x,y,x,y)
  }
}

// The two branches face opposite sides of the entrance. A steep copper
// spire marks A and a ribbed dome marks B. The numeral uses hand-built
// strokes so the design stays readable even before fonts have loaded.
function belfry(c,e,color,age,second,time){
  const top=-67-(age-2)*9
  c.save();c.translate(second?53:-53,11)
  shape(c,ink,-17,-3,0,-11,17,-3,17,3,0,10,-17,3)
  shape(c,'#ae8154',-16,-3,0,-10,16,-3,16,1,0,8,-16,1)
  shape(c,'#f8dcaa',-16,-3,0,-10,16,-3,0,4)
  for(const s of [-1,1]){
    shape(c,s<0?'#e8be82':'#906445',0,2,s*13,-4,s*13,top,0,top-4)
    for(let i=-3;i>top;i-=7)line(c,'#49322277',.8,0,i,s*13,i-5)
    line(c,ink,2,s*13,top,s*13,-5)
    line(c,pale,1,s*11.3,top,s*11.3,-5)
  }
  for(const y of [-6,top+1]){
    line(c,ink,5,-15,y-4,0,y+1,15,y-4)
    line(c,gold,3,-15,y-4,0,y+1,15,y-4)
    line(c,pale,.9,-15,y-5,0,y,15,y-5)
  }
  c.translate(0,top)
  // Dye the folds and the roof inlays independently of the clan glyph.
  shape(c,ink,-11,0,11,0,11,46,0,54,-11,46)
  shape(c,color,-10,1,10,1,10,45,0,52,-10,45)
  shape(c,'#2114256b',2,1,10,1,10,45,2,50)
  line(c,gold,1,-9,3,-9,44,0,50,9,44,9,3)
  // The Town Center crest sits 37 pixels above its anchor. Position its
  // center between the cornice and the gilt age panel on this tower.
  c.save();c.translate(0,11);c.scale(.79,.79);c.translate(0,37)
  drawStandard(c,{...e,type:'keep',progress:1,age:1},color,time)
  c.restore()
  shape(c,'#172334',-9,21,9,21,9,41,0,46,-9,41)
  line(c,pale,1,-8,22,8,22)
  const bars=age===4?[-5]:age===3?[-5,0,5]:[-3,3]
  for(const x of bars){
    line(c,pale,2.2,x,27,x,38)
    for(const y of [27,38])line(c,pale,1.3,x-1.6,y,x+1.6,y)
  }
  if(age===4)line(c,pale,2,-1,27,3,38,7,27)
  if(second){
    c.beginPath();c.moveTo(-15,-4)
    c.bezierCurveTo(-18,-19,-6,-15,0,-26)
    c.bezierCurveTo(6,-15,18,-19,15,-4)
    c.closePath();c.fillStyle='#26665f';c.fill()
    c.strokeStyle=ink;c.lineWidth=1.8;c.stroke()
    for(const i of [-1,-.5,0,.5,1]){
      c.beginPath();c.moveTo(0,-26)
      c.bezierCurveTo(i*4,-18,i*16,-18,i*14,-4)
      c.strokeStyle=i>0?gold:pale;c.lineWidth=1.2;c.stroke()
    }
    dot(c,-5,-14,2,'#ffeebb9e')
  }else{
    shape(c,ink,-18,-4,0,-30,18,-4,0,1)
    shape(c,'#cf7343',-16,-5,0,-28,0,-1)
    shape(c,'#803922',16,-5,0,-28,0,-1)
    for(let y=-6;y>=-20;y-=5){
      const w=(28+y)*.67
      line(c,bronze,1.7,-w,y,0,y+3,w,y)
      line(c,'#f9b763',.9,-w,y-1,0,y+2,w,y-1)
    }
    line(c,pale,1.2,-17,-5,0,-29,0,-1)
  }
  line(c,ink,3,0,-26,0,-34)
  line(c,gold,1.5,0,-26,0,-34)
  dot(c,0,-34,3.2,bronze);dot(c,-.5,-34.5,2.6,gold);dot(c,-1.3,-35.4,1,pale)
  c.restore()
}

export function drawLandmark(c,e,color,time,draw){
  const age=Number(e.type[8]),second=e.type.endsWith('b'),side=second?-1:1
  const hall=(halls[e.faction]||halls.mooks)[2*(age-2)+Number(second)]
  const [w,h]=dimensions[hall]
  const scale=Math.min((114+5*(age-2))/w,(99+10*(age-2))/h)
  function building(type,x,y,s){
    c.save();c.translate(x,y);c.scale(s,s)
    draw(c,{...e,type,variant:undefined},color,time)
    c.restore()
  }
  c.save();c.lineJoin='round';c.lineCap='round'
  court(c)
  building('tower',side*45,-9,.9+(age-2)*.19)
  if(age===4)building('tower',-side*42,-12,1.03)
  building(hall,side*3,-3,scale)
  if(e.progress<1)c.globalAlpha*=.18+e.progress*.7
  belfry(c,e,color,age,second,time)
  c.restore()
}
