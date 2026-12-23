// Each hall keeps its clan's painted masonry, scale and fabric mask. A
// stepped court, flanking towers and heraldic belfry identify the age path.
import {drawArt,setOrigin} from './density.js'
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
function shade(c,x,y,u,v,...colors){
  const g=c.createLinearGradient(x,y,u,v)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}

// Paint the stone and metalwork once, at the same resolution as the halls.
// The clan crest sits on top so its light can still move independently.
const tiles=new Map()
function tile(c,id,left,top,width,height,paint){
  if(typeof document==='undefined'){c.save();paint(c);c.restore();return}
  let canvas=tiles.get(id)
  if(!canvas){
    canvas=document.createElement('canvas')
    canvas.width=width*3;canvas.height=height*3
    const ctx=canvas.getContext('2d')
    ctx.save();ctx.scale(3,3);ctx.translate(left,top)
    ctx.lineCap='round';ctx.lineJoin='round'
    paint(ctx)
    ctx.restore()
    // A fine, repeatable grain breaks up the linear washes on each stone.
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
    const p=pixels.data
    let seed=179
    for(let i=0;i<p.length;i+=4){
      if(!p[i+3])continue
      seed=(Math.imul(1664525,seed)+1013904223)>>>0
      const light=(seed>>>27)-15
      p[i]+=light;p[i+1]+=light;p[i+2]+=light
    }
    ctx.putImageData(pixels,0,0)
    if(tiles.size>=48)tiles.delete(tiles.keys().next().value)
    tiles.set(id,canvas)
  }
  drawArt(c,canvas,-left,-top,width,height)
}

function court(c){
  shape(c,'#241a1577',-84,2,0,-28,84,2,84,8,0,35,-84,8)
  for(const d of [-1,1]){
    const wall=shade(c,0,24,d*2,32,'#533227',d<0?'#cb9669':'#96674a','#593628')
    shape(c,wall,0,24,d*81,-3,d*81,6,0,33)
    line(c,'#331e1b8c',1,d*81,5.4,0,32.4)
    line(c,'#e7bc897c',.68,d*81,4.7,0,31.7)
    for(let i=1;i<12;i++){
      const x=i*6.75*d,y=26-2.25*i
      line(c,'#4d342bb0',.7,x,y,x,y+5)
      line(c,'#ffe2a578',.6,x+1,y,x+1,y+4)
    }
  }
  shape(c,shade(c,-69,-20,66,15,'#c19c75','#e3c79d','#a4856e'),-81,-2,0,-29,81,-2,0,25)
  for(let i=-7;i<=7;i++)for(const d of [-1,1]){
    const x=i*5.4*d,y=-2-i*1.8
    line(c,'#714b3060',.59,x-d*40.5,y-13.5,x+d*40.5,y+13.5)
    line(c,'#fff1cf76',.44,x-d*40.5,y-13,x+d*40.5,y+14)
  }
  line(c,'#69442e',2.2,-81,0,0,27,81,0)
  line(c,'#d9b185',1.8,-81,-1,0,26,81,-1)
  line(c,'#fff1cb',.7,-81,-2,0,25,81,-2)
  line(c,'#805c4070',.65,-76,-2,0,23.4,76,-2)
  for(let k=0;k<4;k++){
    const x=13+2*k,y=18+4*k
    shape(c,shade(c,0,y,0,y+4,'#523223','#ad805a','#603f2f'),-x,y,x,y,x,y+4,-x,y+4)
    shape(c,shade(c,-x,y,x,y-2,'#c19a74','#f2d3a4','#d0ab80'),-x+2,y-3,x-2,y-3,x,y,-x,y)
    line(c,'#ffe8be',.72,-x,y,x,y)
    for(let i=-11+(k%2)*5;i<13;i+=11){
      line(c,'#76503c7d',.59,i,y-2.8,i*1.09,y,i*1.09,y+1.2)
    }
  }
}

// The two branches face opposite sides of the entrance. A steep copper
// spire marks A and a ribbed dome marks B. The numeral uses hand-built
// strokes so the design stays readable even before fonts have loaded.
function belfry(c,color,age,second){
  const top=-67-(age-2)*9
  c.save();c.translate(2,-1);c.scale(23,11)
  const shadow=c.createRadialGradient(0,0,0,0,0,1)
  shadow.addColorStop(0,'#211312ed');shadow.addColorStop(.69,'#2d1816a8');shadow.addColorStop(1,'#29131300')
  c.fillStyle=shadow;c.fillRect(-1,-1,2,2);c.restore()
  shape(c,'#472b20',-17,-3,0,-11,17,-3,17,3,0,10,-17,3)
  shape(c,shade(c,-16,0,16,0,'#855035','#d6a469','#b88858','#6a4334','#996947'),-16,-3,0,-10,16,-3,16,2,0,9,-16,2)
  shape(c,shade(c,-16,0,16,0,pale,'#d9ad7f'),-16,-3,0,-10,16,-3,0,4)
  line(c,'#f7ce95',.55,-16,1,0,8,16,1)
  line(c,'#6a3d25',.8,-16,-1,0,6,16,-1)
  for(const s of [-1,1]){
    const wall=s<0?shade(c,0,0,-13,0,'#f8d39c','#d9ac76','#ffdaa4','#b68655'):
      shade(c,0,0,13,0,'#896040','#ab7651','#764836','#b4815c')
    shape(c,wall,0,3,s*13,-3,s*13,top,0,top-4)
    for(let i=1;i>top;i-=4){
      const x=((i-1)%8===0?4:8)*s
      line(c,'#613a297d',.55,0,i,s*13,i-5)
      line(c,'#ffe7b770',.49,0,i+.6,s*13,i-4.4)
      line(c,'#613a2994',.5,x,i-Math.abs(x)*.39,x,i-Math.abs(x)*.39-3.8)
    }
    line(c,'#5c382b',1.3,s*13,top,s*13,-4)
    line(c,s<0?'#ffeabb':'#d4a06e',1,s*11.9,top,s*11.9,-4)
    if(age>=3){
      const x=6.2*s,y=top+56
      line(c,'#ffdfab',5.7,x,y,x,-14)
      line(c,'#694731',4.9,x,y,x,-14)
      line(c,'#311e18',3.6,x,y+.2,x,-14)
      line(c,'#d49f67',.58,x-1.5,y,x-1.5,-14)
      line(c,'#624332',1.8,x-3,-11,x+3,-11)
      line(c,'#f2c689',1.12,x-3,-12,x+3,-12)
    }
  }
  const metal=shade(c,-16,0,16,0,'#9e6232','#e1a657','#ffe7a4','#bc7936','#87502e','#bf8546')
  for(const y of [-4,top+1]){
    line(c,'#482914c9',5.3,-14.5,y-3,0,y+2,14.5,y-3)
    line(c,metal,4.4,-14.5,y-4,0,y+1,14.5,y-4)
    line(c,'#8b4f2f',.76,-15,y-3.5,0,y+1.5,15,y-3.5)
    line(c,'#ffe9ae',.67,-15,y-5.3,0,y-.3,15,y-5.3)
    for(let i=-4;i<=4;i++)dot(c,i*3.3,y-1.1*Math.abs(i),.47,'#fff0bcab')
  }
  c.translate(0,top)
  // Dye the folds and the roof inlays independently of the clan glyph.
  shape(c,'#2c1814b0',-10,0,11,0,12,47,1,55,-10,47)
  shape(c,color,-10,1,10,1,10,45,0,52,-10,45)
  const folds=shade(c,-10,0,10,1,'#291320bd','#fff0a951','#230e2565','#fff3db35','#58202939','#2e11258f','#ffe7b12b','#240e259d')
  shape(c,folds,-10,1,10,1,10,45,0,52,-10,45)
  shape(c,shade(c,0,0,0,12,'#24151cd6','#311c1400'),-10,1,10,1,10,12,-10,12)
  line(c,metal,.91,-9,3,-9,44,0,50,9,44,9,3)
  line(c,'#fff6c68f',.43,-8,3,-8,43,0,48.6,8,43,8,3)
  for(let y=4;y<44;y+=2)for(const x of [-9,9])dot(c,x,y,.29,pale)
  shape(c,shade(c,-9,25,9,26,'#342027','#122438','#2c3a50','#142335','#291c29'),-9,21,9,21,9,41,0,46,-9,41)
  line(c,metal,.71,-8,41,0,45.5,8,41)
  line(c,metal,1.42,-8,21.5,8,21.5)
  line(c,pale,.5,-8,21,8,21)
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
    c.closePath()
    c.fillStyle=shade(c,-15,-15,15,-9,'#584331','#49988a','#9fb89a','#368176','#265654','#173635','#436b59')
    c.fill()
    c.strokeStyle='#483222';c.lineWidth=1.3;c.stroke()
    c.save();c.clip()
    c.fillStyle=shade(c,0,-26,0,-4,'#fff1c359','#fff3c400','#23122400','#1c171990')
    c.fillRect(-18,-26,36,22)
    for(let y=-6;y>-24;y-=2.7){
      line(c,'#1a24216a',.43,-15,y-2,-8,y-.5,0,y,8,y-.5,15,y-2)
      line(c,'#ebdfb563',.46,-15,y-1.5,-8,y,0,y+.5,8,y,15,y-1.5)
    }
    c.restore()
    for(const i of [-1,-.5,0,.5,1]){
      c.beginPath();c.moveTo(0,-26)
      c.bezierCurveTo(i*4,-18,i*16,-18,i*14,-4)
      c.strokeStyle='#462711a2';c.lineWidth=1.8;c.stroke()
      c.strokeStyle=metal;c.lineWidth=1;c.stroke()
      c.strokeStyle=i>0?gold:pale;c.lineWidth=.44;c.stroke()
    }
    line(c,metal,2.2,-15,-4,15,-4)
    line(c,pale,.52,-15,-5,15,-5)
  }else{
    shape(c,'#673a21',-18,-4,0,-30,18,-4,0,1)
    shape(c,shade(c,-15,-5,1,-12,'#a8532d','#df8647','#fbba6d','#bf602a'),-16,-5,0,-28,0,-1)
    shape(c,shade(c,0,-12,16,-5,'#713924','#a4542d','#672e1e'),16,-5,0,-28,0,-1)
    for(let y=-5;y>=-25;y-=3){
      const w=(28+y)*.67,drop=w*.24
      line(c,'#623224cc',1,-w,y,0,y+drop,w,y)
      line(c,'#ffcb826e',.55,-w,y-.79,0,y+drop-.79,w,y-.79)
      for(let i=-w+1.3;i<w;i+=3){
        const v=y+drop-.24*Math.abs(i)
        line(c,'#73311f97',.43,i,v,i*.87,v-2.7)
      }
    }
    line(c,metal,1.65,-17,-5,0,-1,17,-5)
    line(c,'#ffe5ae',.8,-17,-5,0,-29,0,-1)
  }
  line(c,'#50301f',2.4,0,-26,0,-34)
  line(c,gold,1.4,-.2,-26,-.2,-34)
  line(c,bronze,2,-1.6,-27,1.6,-27)
  line(c,pale,.62,-1.5,-27.5,1.5,-27.5)
  const knob=c.createRadialGradient(-1,-35,.13,0,-34,3)
  knob.addColorStop(0,pale);knob.addColorStop(.57,gold);knob.addColorStop(1,bronze)
  dot(c,0,-34,2.86,knob);dot(c,-1,-35.1,.72,pale)
}

export function drawLandmark(c,e,color,time,draw){
  setOrigin() // Its halls and towers are each scaled into place.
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
  tile(c,'court',85,30,170,66,court)
  building('tower',side*45,-9,.9+(age-2)*.19)
  if(age===4)building('tower',-side*42,-12,1.03)
  building(hall,side*3,-3,scale)
  if(e.progress<1)c.globalAlpha*=.18+e.progress*.7
  c.translate(second?53:-53,11)
  tile(c,e.type+color,23,124,48,136,ctx=>belfry(ctx,color,age,second))
  // The crest sits between the cornice and the gilt age panel.
  c.translate(0,-56-(age-2)*9);c.scale(.79,.79);c.translate(0,37)
  drawStandard(c,{...e,type:'keep',progress:1,age:1,standardMount:'landmark'},color,time)
  c.restore()
}
