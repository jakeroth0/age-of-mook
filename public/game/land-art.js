// Isometric scenery in logical pixels, also sampled into the Windows atlas.
// One tile spans (33,17) or (-33,17). The origin is the center of its base.
import {paintMuster} from './muster.js'
import {placeArt} from './density.js'
import {paintWildlife} from './wildlife-sheet.js'
export const landSizes={
  stone:[60,32,29],deer:[40,39,19],farm:[70,33,33],
  gate:[51,54,25],stonegate:[55,63,28],palisade:[47,37,24],wall:[52,44,25],
  monument:[160,151,80],castle:[170,146,84],blacksmith:[129,99,68],university:[150,134,76]
}
// Wall body, coping, gate roof and palisade timbers. These remain fixed
// when the owner picks another cloth color.
const masonry={
  mooks:['#c4a883','#ffe2a8','#a54f29','#ab7043'],
  burd:['#9ba1a6','#e3e3d7','#394565','#695448'],
  mooch:['#d2a25e','#ffe19b','#cf8a24','#af763b'],
  salmon:['#c5b69e','#fff1c9','#277667','#80624a'],
  husky:['#817268','#bfb6a7','#393848','#883d26'],
  josh:['#52545b','#b2945e','#2e3038','#554739'],
  davis:['#a25739','#f8d5a6','#525331','#735439']
}
// Looking along a fence, the top and the nearest upright remain visible
// even when the face projects to zero width. Keep the same clan materials.
export function drawFenceEnd(c,art,color,dx,dy,whole){
  const [brick,trim,roof,timber]=masonry[art.faction]||masonry.mooks
  const stone=art.type==='wall',r=stone?7:4,h=stone?31:24
  const length=Math.abs(dy),front=whole?length/2:Math.max(0,dy/2)
  const back=whole?-length/2:Math.min(0,dy/2)
  c.save()
  c.transform(1,0,dx/dy,1,0,0)
  function rect(ink,x,y,w,d){c.fillStyle=ink;c.fillRect(x,y,w,d)}
  rect('#16161355',-r-3,back,r*2+6,front-back+3)
  if(art.progress<1)c.globalAlpha*=.35+.65*art.progress
  rect('#33291f',-r,back-h,r*2,front-back+h)
  rect(stone?brick:timber,1-r,back-h+1,r*2-2,front-back+h-2)
  for(let y=back-h;y<front-h;y+=stone?8:4){
    rect(trim,1-r,y,r*2-2,1.25)
    rect(stone?'#655444':'#603b23',1-r,y+2,r*2-2,1)
    if(stone)rect('#665744',r-3,y,3,5)
  }
  for(let y=front-h;y<front;y+=stone?5:9)rect('#38291fb0',1-r,y,r*2-2,1)
  rect(stone?trim:roof,-r,front-h,r*2,2)
  rect('#372b21',-3,front-h+3,7,9)
  rect(color,-2,front-h+4,5,7)
  c.restore()
}

function paint(c,e,color,time){
  const {type:t}=e
  const dark='#433022',shadow='#22170955',light='#ffdc94'
  let seed=287
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  function poly(f,...xy){
    c.beginPath();c.moveTo(xy[0],xy[1])
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1])
    c.closePath();c.fillStyle=f;c.fill()
  }
  function line(f,w,...xy){
    c.strokeStyle=f;c.lineWidth=w;c.beginPath();c.moveTo(xy[0],xy[1])
    for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1])
    c.stroke()
  }
  function oval(f,x,y,w,h,rot=0){
    c.beginPath();c.ellipse(x,y,w,h,rot,0,Math.PI*2);c.fillStyle=f;c.fill()
  }
  function square(f,x,y,w,h){c.fillStyle=f;c.fillRect(x,y,w,h)}
  function flag(x,y,k){
    line(dark,1.45,x,y,x,y-k)
    oval('#ffd578',x,y-k-1,1.35,1.35)
    poly('#4b301a',x,y-k,x+13,y-k+1,x+10,y-k+5,x+13,y-k+9,x,y-k+8)
    poly(color,x,y-k,x+12,y-k+1,x+9,y-k+4,x+12,y-k+8,x,y-k+7)
    line('#fff1c780',.9,x,y-k+1,x+9,y-k+2)
  }
  function piece(type,x,y,scale){
    c.save();c.translate(x,y);c.scale(scale,scale)
    if(!paintMuster(c,{...e,type,progress:1},color,time,false,0)){
      square('#ad8864',-29,-38,58,38);poly('#74402d',-36,-38,0,-67,36,-38)
      square(dark,-7,-25,14,25);flag(0,-63,20)
    }
    c.restore()
  }
  if(t==='stone'){
    oval('#35261630',1,4,29,9)
    oval('#251f1870',0,5,26,6.5)
    if(paintWildlife(c,'stone',0,10,59,39))return
    for(const [x,y,w,h] of [[-12,-5,14,15],[6,-2,13,26],[17,2,11,13],[-18,3,9,9],[-5,7,12,15],[12,8,9,9],[-21,7,5,6],[2,11,4,4],[24,7,4,4]]){
      poly('#30363a',x-w,y,x-w*.77,y-h*.81,x+w*.3,y-h,x+w*.85,y-h*.7,x+w,y,x+.2*w,y+3)
      poly('#78868c',x-w+1,y-.4,x-w*.74,y-h*.8,x+w*.21,y-h+.6,x+w*.33,y-h*.5,x,y+2)
      poly('#b4c0bd',x-w*.74,y-h*.8,x+w*.2,y-h+.4,x+w*.79,y-h*.67,x-w*.25,y-h*.52)
      line('#e1e6d3',.85,x-w*.7,y-h*.79,x+w*.19,y-h+.4)
      poly('#48555e',x-w*.25,y-h*.5,x+w*.8,y-h*.67,x+w*.93,y,x+.14*w,y+1)
      for(let j=0;j<7;j++)square('#fbffe158',x-w*.65+rand()*w,y-h*rand()*.63,rand()*2,.75)
    }
  }else if(t==='deer'){
    if((e.id||0)%2)c.scale(-1,1)
    const stag=(e.id||0)%3!==0
    // Switch independently painted grazing and watchful poses at different
    // times within a herd. Native single-frame exports keep the raised head.
    const grazing=e.artPose==null&&(time+(e.id||0)*2.93)%16>10
    oval('#30201028',-1,0,18,4.2)
    oval('#29170949',-2,.45,15.5,2.6)
    if(e.hunted){
      if(paintWildlife(c,'venison',0,2,40,15))return
    }else if(grazing){
      if(stag?paintWildlife(c,'stagLow',2,1,39,28):paintWildlife(c,'doeLow',1,1,33,27))return
    }else if(stag?paintWildlife(c,'stag',1,1,35,41):paintWildlife(c,'doe',1,1,32,34))return
    if(e.hunted){c.translate(0,-2);c.scale(1,.72);c.rotate(.08)}
    else {
      for(const [x,b,d] of [[-10,0,-4],[5,0,3],[-8,1,1],[8,1,-1]]){
        line(b?'#713e1e':dark,2.15,x,-13,x+(x<0?-2:1),-6,x+d,0)
        line('#281e18',1.8,x+d,0,x+d+1,0)
      }
      c.translate(0,-12)
    }
    oval('#663c21',-1,-2,13,5.9)
    oval('#c18046',-2,-3,12,5.5)
    oval('#e7b569',-5,-5.2,7,2.6,-.08)
    oval('#fff0bd',-12,-4,2,3.4,.6)
    oval('#fff0bd',0,1.2,6.3,1.4)
    for(let i=0;i<8;i++)oval('#f9d790',-9+rand()*9,-2-rand()*3,.65,.45)
    c.translate(7,-4);c.rotate(e.hunted?1.66:.19*Math.sin(time*1.8+(e.id||0)*4))
    poly('#985125',-4,1,2,-12,6,-12,3,3,1,5)
    poly('#f5cc8b',2,4,5,-10,7,-11,4,1)
    if((e.id||0)%3!==0&&!e.hunted){
      for(const d of [-1,1]){
        line('#583b24',1.25,3,-13,3+d*4,-19,d*7,-23)
        line('#754a29',1.15,3+d*3,-18,4+d*2,-22)
        line('#efd6a9',.55,3+d*4,-19,d*7,-23)
      }
    }
    oval('#78391a',1,-14,4,1.5,.63);oval('#b4682e',5,-12,4.2,3.4)
    poly('#d49256',5,-15,12,-11,10,-9,5,-9)
    oval('#2e201a',11,-10,1.4,1.1);oval('#151315',6,-13,1,1)
    oval('#ffefc1',6.3,-13.3,.34,.34)
  }else if(t==='farm'){
    poly('#4a361f',-33,1,0,-17,33,1,0,18)
    poly('#956535',-32,-1,0,-17,32,-1,0,15)
    for(let a=-6;a<=6;a+=2){
      const x=a*2.21,y=x*.515
      line('#54341f',2.6,x-15,y+7.73,x+15,y-7.73)
      for(let j=14;j>=-14;j-=1.35){
        const u=x+j+rand(),v=y-j*.515+rand()
        const h=3.8+rand()*3.4
        line('#706324',1.6,u,v,u-.9,v-h)
        line(rand()<.55?'#f5cb4e':'#c69c2f',1.3,u-.15,v-1,u-.55,v-h)
        oval(rand()<.5?'#ffe7a1':'#ebba47',u-.5,v-h,.75,1.45,-.5)
      }
    }
    for(const d of [-1,1]){
      for(let i=0;i<4;i++){
        const x=d*(1+i*10),y=16-i*5.15
        line(dark,2,x,y,x,y-7);line('#e5b36d',.9,x-.3,y-1,x-.3,y-7)
      }
      line('#653c22',2,0,13,d*31,-3)
      line('#d59651',.8,0,12.4,d*31,-3.6)
    }
    flag(-19,-6,19)
  }else if(['palisade','gate','wall','stonegate'].includes(t)){
    const gate=t==='gate'||t==='stonegate',stone=t==='wall'||t==='stonegate'
    const [brick,trim,roof,timber]=masonry[e.faction]||masonry.mooks
    if(e.axis==='y')c.scale(-1,1)
    c.save();c.transform(1,.51515,0,1,0,0)
    square(shadow,-24,-2,42,8)
    if(!stone){
      for(let i=-16;i<=16;i+=4){
        const h=gate?25:22+3*rand()
        square(dark,i-2.4,-h,4.7,h+2)
        square(timber,i-1.95,-h+1,3.65,h)
        square(trim,i-1.85,-h,1,h-1)
        poly('#edc682',i-2,-h,i,-h-4,i+2,-h)
        poly('#916033',i,-h-4,i+2,-h,i,-h)
      }
      for(const y of [-17,-5]){
        square(dark,-17,y,34,3);square(roof,-17,y,34,1.35)
        for(let i=-15;i<17;i+=6)square('#202525',i,y+1,1.25,1.25)
      }
    }else{
      square('#413c35',-17,-28,34,30)
      for(let row=0;row<6;row++){
        for(let i=-16.5-(row%2)*4;i<16.5;i+=8.25){
          const l=Math.max(i,-16.5),w=Math.min(16.5,i+8.25)-l
          const y=1-row*4.9
          square(brick,l,y-4.4,w-.38,4.3)
          square(['#57351c18','#31191030','#ffebb91c','#291d1838'][Math.floor(rand()*4)],l,y-4.4,w-.38,4.3)
          square(trim,l,y-4.4,w-.45,.65)
        }
      }
      poly(trim,-17,-28,-11,-34,23,-34,17,-28)
      poly('#5d594f',17,-28,23,-34,23,-5,17,1)
      for(let a=-16;a<=14;a+=8){
        square('#665a49',a,-34,5,6);square(brick,a,-34,4.2,5.3)
        square(trim,a,-34,5,1)
      }
      square(trim,-17,-27,34,1.5)
      if(e.faction==='husky'){
        poly('#342c28',-19,-28,-14,-38,21,-38,19,-28)
        for(let i=-16;i<=16;i+=3)line('#66646a',1.2,i,-29,i+2,-37)
        line('#e9ce91',1,-18,-29,18,-29)
      }else if(e.faction==='salmon'){
        for(let i=-15;i<=15;i+=4)square('#473627',i,-26,1.8,3)
      }else if(e.faction==='mooch'){
        for(let i=-14;i<=14;i+=7)poly('#208784',i-3,-26,i,-23,i+3,-26)
      }else if(e.faction==='josh'){
        for(const a of [-13,12])poly('#bea068',a-1,-28,a+1,-28,a+3,1,a-3,1)
      }else if(e.faction==='davis'){
        square(roof,-17,-25,34,3)
        for(const x of [-11,11]){
          square(trim,x-2.5,-29,5,29)
          square('#955c3b',x+1,-27,1.5,27)
          square(roof,x-3,-31,6,3)
        }
      }else if(e.faction==='burd'){
        for(const a of [-10,10])square('#343138',a,-22,2,7)
      }else line('#a25327',1.8,-17,-24,17,-24)
    }
    if(gate){
      square('#38241c',-12,-24,24,25)
      for(let a=-11;a<12;a+=3){square(timber,a,-22,2.3,22);square('#c8874a',a,-22,.55,21)}
      for(const y of [-6,-16]){square('#263132',-11,y,22,2);for(let j=-10;j<11;j+=5)square('#ffc555',j,y,1,1)}
      line('#352821',2.4,0,0,0,-23)
      square(color,-15,-28,30,3);square(light,-15,-28,30,.75)
      for(const x of [-14,14]){
        square('#413420',x-3,-36,6,37);square(stone?brick:timber,x-2.5,-36,4,36)
        square('#f2d59d',x-2.5,-36,1,34);poly(roof,x-5,-36,x,-43,x+5,-36)
      }
    }
    if(e.faction==='davis'){
      // A pair of brass chevrons, like the captain’s sleeve.
      for(const x of [-10,10])for(const y of [-10,-13]){
        line('#edc771',1.3,x-2.5,y,x,y-1.8)
        line('#edc771',1.3,x,y-1.8,x+2.5,y)
      }
    }
    c.restore()
    if(gate)flag(-14,-46,12)
    else{square(dark,-3,-25,7,10);poly(color,-2,-24,3,-24,3,-16,.5,-14,-2,-16)}
  }else if(t==='monument'){
    piece('monastery',0,-13,1)
    for(const d of [-1,1])piece('tower',d*46,12,.75)
    for(let i=0;i<4;i++){
      const w=37-i*3,y=29-i*4
      poly('#714e2a',-w,y-9,0,y+2,w,y-9,w,y-5,0,y+6,-w,y-5)
      poly('#e6ce96',-w,y-9,0,y-20,w,y-9,0,y+2)
    }
    for(const d of [-1,1]){
      flag(29*d,0,41)
      line('#57442e',6,20*d,6,20*d,-49)
      line('#fee5a1',3,20*d-1,6,20*d-1,-48)
      square('#d3a553',20*d-5,-51,10,5)
    }
    poly('#5d4736',-21,-48,0,-61,21,-48)
    poly('#d49948',-24,-49,0,-64,24,-49)
    poly(color,-15,-51,0,-60,15,-51)
    oval('#624c2a',0,-131,15,15);oval('#eac37c',0,-131,14,14);oval('#214455',0,-131,11.5,11.5)
    for(let i=0;i<8;i++){
      const a=i*.7854;c.save();c.translate(0,-131);c.rotate(a)
      poly(i%2?'#ffdd85':'#fff0be',-2,0,0,i%2?-10:-17,2,0)
      c.restore()
    }
    oval(color,0,-131,3,3)
  }else if(t==='castle'){
    piece('keep',0,-9,1.04)
    for(const d of [-1,1])piece('tower',d*52,7,.92)
    piece('barracks',0,21,.68)
    for(const d of [-1,1])flag(d*42,-46,36)
  }else if(t==='blacksmith'){
    piece('workshop',-4,1,.87)
    square('#59453e',24,-82,11,54)
    for(let j=0;j<10;j++){
      square('#905742',24,-81+j*5,8,4);square('#c38a55',24,-81+j*5,1.6,4)
    }
    square('#433533',22,-83,15,4);square('#cf8157',22,-83,14,1.5)
    oval('#532e1c',25,-10,14,13);oval('#ff6116',25,-8,10,9)
    oval('#ffcf44',25,-6,7,5);oval('#ffff97',25,-5,4,2)
    square('#693f20',-20,-7,16,13);oval('#a36732',-12,-7,9,4)
    poly('#252628',-26,-18,1,-18,-4,-13,-10,-12,-8,-8,-17,-8,-14,-12,-20,-12)
    line('#a5b8b9',1.4,-26,-18,1,-18)
    flag(-41,-29,30)
  }else{
    piece('school',-14,4,.94)
    piece('monastery',22,5,.83)
    piece('house',-16,17,.66)
    flag(0,-75,46)
    oval('#4b311b',0,-113,9,9);oval('#cb9740',0,-113,7.5,7.5)
    oval('#344653',0,-113,5.75,5.75);line(light,1.35,0,-117,0,-113,4,-111)
  }
}

const tiles=new Map()
export function drawLand(c,e,color,time){
  const size=landSizes[e.type]
  if(!size)return false
  c.save()
  c.lineJoin='round';c.lineCap='round'
  if(e.type==='deer'||e.type==='stone')paint(c,e,color,time)
  else{
    const [w,h,r]=size
    const key=e.type+color+(e.faction||'')+(e.axis==='y'?'y':'x')
    let tile=tiles.get(key)
    const width=w+22,height=h+r*.59+24,x=width/2,y=h+10
    // Large buildings reuse the loaded art atlas. Do not cache fallback art
    // during loading. Small scenery benefits most from avoiding repeat paints.
    const cacheable=w<100
    if(!tile&&cacheable){
      tile=document.createElement('canvas')
      tile.width=Math.ceil(width*3); tile.height=Math.ceil(height*3)
      const ctx=tile.getContext('2d')
      ctx.scale(3,3);ctx.translate(x,y);ctx.lineJoin='round';ctx.lineCap='round'
      paint(ctx,e,color,time)
      tiles.set(key,tile)
    }
    const blit=()=>tile?placeArt(c,tile,-x,-y,width,height):paint(c,e,color,time)
    if(e.progress<1){
      c.save();c.globalAlpha*=.28;blit();c.restore()
      const edge=-h*e.progress
      c.save();c.beginPath();c.rect(-x,edge,width,height);c.clip();blit();c.restore()
      c.strokeStyle='#674624';c.lineWidth=2
      c.strokeRect(-r*.54,edge-4,r*1.08,6-edge)
    }else{
      blit()
      if(e.type==='blacksmith'){
        for(let i=0;i<4;i++){
          const u=(time*.65+i*.25)%1
          c.fillStyle='rgba(216,203,163,'+(.45*(1-u))+')';c.beginPath()
          c.arc(29+u*8,-84-u*23,2+u*5,0,2*Math.PI);c.fill()
        }
      }
    }
  }
  c.restore()
  return true
}
