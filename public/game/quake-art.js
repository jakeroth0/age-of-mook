// Josh's living siege engine. All coordinates are in unzoomed map pixels.
// The Windows atlas is painted by this same joint rig at double resolution.
// No random source or game time enters a pose. Walking, breathing and the
// opening of the furnace are driven by the frame selected by the renderer.
export const QUAKE_FRAMES = 17
const TAU = Math.PI*2
const ink='#16151a', basalt='#353134', deep='#211d21', brass='#bd8042', gilt='#eec171'
const glow='#ff761d', spark='#ffcc55'
const idle = [0,1,2]
const furnace = [
  // mouth x, y, lift at shoulder, jaw angle, neck rotation, internal heat
  [49,-61, 3,.28,-.14,.28], [49,-62, 6,.56,-.15,.62],
  [55,-57, 3,.81,.01,1], [55,-57, 2,.74,.05,.94],
  [53,-56, 0,.48,.01,.49], [52,-54,-1,.21,.02,.23]
]
function rig(frame){
  const walk=frame>=3&&frame<=10
  const t=walk ? (frame-3)*TAU/8 : 0
  const breathing=frame<3 ? idle[frame]-1 : 0
  const pulse=walk ? Math.sin(2*t+.58) : 0
  const attack=furnace[frame-11]
  const [mx,my,lift,jaw,nod,heat]=attack||[
    51+(walk ? 1.5*Math.cos(t) : 0),
    -54-breathing-1.65*pulse, breathing*.85+pulse,
    .065+.021*breathing,.025*pulse,.12+.06*breathing
  ]
  return {t,walk,mx,my,lift,jaw,nod,heat,
    sx: 10+(walk ? Math.sin(t)*1.3 : 0), sy:-43-lift,
    hx:-21+(walk ? 1.35*Math.cos(t) : 0), hy:-30+.86*pulse-.2*breathing,
    sweep:walk ? Math.sin(t+.6)*7 : breathing*2.4-heat*4}
}

// Low-poly planes, little chips on the basalt edges and hard specular
// streaks on brass share a light from the upper left.
export function drawQuakehorn(c,dye,frame=0) {
  c.save()
  // At gameplay scale the mouth at full blast is (+51, -52) from the feet.
  c.scale(.92,.92)
  const r=rig(frame)
  c.lineJoin='round'; c.lineCap='round'
  function path(coords,fill,edge,width=1){
    c.beginPath(); c.moveTo(coords[0],coords[1])
    for(let i=2;i<coords.length;i++){
      const p=coords[i]
      if(typeof p==='number')c.lineTo(p,coords[++i])
      else if(p.length===4)c.quadraticCurveTo(...p)
      else c.bezierCurveTo(...p)
    }
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
  }
  const line=(color,w,...xy)=>path(xy,null,color,w)
  function oval(x,y,w,h,fill,edge,lw=1,angle=0){
    c.beginPath();c.ellipse(x,y,w,h,angle,0,TAU)
    if(fill){c.fillStyle=fill;c.fill()}
    if(edge){c.lineWidth=lw;c.strokeStyle=edge;c.stroke()}
  }
  function ramp(x,y,u,v,...colors) {
    const g=c.createLinearGradient(x,y,u,v)
    colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s)); return g
  }
  function light(x,y,w,colors){
    const g=c.createRadialGradient(x,y,.01,x,y,w)
    colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s))
    oval(x,y,w,w,g)
  }
  // The material stays attached to each plate through the whole cycle.
  function plate(x,y,w,h,angle=0,shine=0,hot=false){
    c.save(); c.translate(x,y); c.rotate(angle); c.scale(w/10,h/10)
    const lit=shine>0
    path([-10,-4,-7,-8,1,-10,7,-7,10,0,5,7,-2,10,-8,6],
      ramp(-3,-9,1,9,lit?'#918477':'#665e5d',lit?'#494951':'#38373e','#25232a','#17171c'),ink,1.45)
    path([-9,-4,-6,-7,0,-9,6,-6,1,-4,-4,1],
      lit?'#a29b8e':'#665f5e')
    path([-7,-4,-1,-6,6,-6,8,-2,1,-3,-4,2],lit?'#66666a':'#4e4b4b')
    path([2,-3,8,-2,7,1,3,6,-1,7],lit?'#36363b':'#29282d')
    path([-9,-3,-5,0,-3,5,-7,4],lit?'#5d5758':'#34333a')
    line(lit?'#d9c3a1':'#a28a70',.83,-8,-6,-4,-8,-.9,-8.5)
    line('#28252b',.64,-3,-5,-1,-3,-2,-1.4,-.1,1)
    line('#bbb29e99',.6,-5,-4,-6,-2, -5,-1)
    if(hot){
      line('#9c3914',1.65,-7,7,-1,9,5,6,9,1)
      line(glow,1,-6,7,-2,8.5,4,6,7,3)
      line(spark,.52,-4,7.7,-1.5,8.3,1,7.2)
    }
    c.restore()
  }
  function stud(x,y,size=1){
    oval(x,y,size,size,'#5c3b25',deep,.56)
    oval(x-.18,y-.34,size*.78,size*.73,gilt)
    oval(x-.44*size,y-.46*size,size*.35,size*.32,'#fff1bd')
  }
  function tooth(x,y,w,h,slope=0) {
    path([x,y,x+w,y-.5,[x+w*.68+slope,y+h*.7,x+w*.33+slope,y+h]],
      ramp(x,y,x,y+h,'#987350','#ffe6b6','#f8edcc'),'#352419',.35)
  }
  function strap(coords,w=4){
    line('#170e12',w+1.6,...coords)
    line('#734324',w,...coords)
    line('#a76d3a',w*.53,...coords)
    line('#54311f',w*.23,...coords)
  }
  function tail() {
    // An armoured taper on a cubic spine. The tip lags behind the pelvis.
    const {hx:x,hy:y,sweep:s}=r
    const point=t=>{
      const q=1-t
      return [q*q*q*x-3*q*q*t*54-3*t*t*q*49-t*t*t*72,
        q*q*q*y+3*q*q*t*(-34+s*.08)+3*q*t*t*(-1+s*.62)+t*t*t*(-14+s)]
    }
    for(let n=0;n<2;n++){
      let l=[],b=[]
      for(let i=0;i<=32;i++){
        const t=i/32,[px,py]=point(t),[nx,ny]=point(t+.005),[ox,oy]=point(t-.005)
        const a=Math.atan2(ny-oy,nx-ox)-Math.PI/2
        const k=(1-t)**1.22*14+1.4-n*1.05
        l.push([px+Math.cos(a)*k,py+Math.sin(a)*k])
        b.push([px-Math.cos(a)*k,py-Math.sin(a)*k])
      }
      path(l.concat(b.reverse()).flat(),n?'#373239':deep,n?null:ink)
    }
    const [tx,ty]=point(1)
    path([tx+5,ty,tx-3,ty-8,tx-2,ty+1,tx+2,ty+3],ramp(tx,ty-7,tx,ty+1,'#ead8a6','#886848','#271819'),ink,1)
    for(let i=12;i>=0;i--){
      const t=i/12,[px,py]=point(t),[nx,ny]=point(t+.02)
      const a=Math.atan2(ny-py,nx-px)+Math.PI
      const size=(1-t)*8+1.65
      c.save();c.translate(px,py);c.rotate(a)
      if(i%2===0){
        path([-.2*size,-.32*size,-1.28*size,-1.46*size,-.56*size,-.38*size],
          ramp(0,-1.4*size,0,0,'#b9a58a',basalt),ink,.9)
      }
      plate(0,-size*.26,size*.89,size*.8,-.37,1,i%3===1)
      plate(0,size*.45,size*.69,size*.54,.12,0)
      c.restore()
    }
  }
  function foot(x,y,front,far,lift){
    c.save();c.translate(x,y)
    c.rotate(lift*.025)
    const size=front ? 1 : .88
    c.scale(size,size)
    path([-7,-6,-4,-11,4,-11,7,-6,9,-2,4,.4,-4,0,-7,-1],
      ramp(-4,-9,2,0,'#635651','#322d30',ink),ink,1.4)
    for(let i=0;i<3;i++){
      const u=5-i*4, v=-3+i*.65
      plate(u,v,4.1,3.1,.28,far?0:1)
      path([u+1,v-.3,[u+5,v-.7,u+6,v+3.5],u+.4,v+2.2],
        ramp(u,v,u+3,v+3,far?'#80694e':'#ddc99b','#896743','#564333'),ink,.64)
    }
    c.restore()
  }
  function leg(front,far){
    const phase=r.t+(far?Math.PI:0)+(front?0:Math.PI*.62)
    const stride=r.walk ? -Math.cos(phase)*8.1 : 0
    const lift=r.walk ? Math.max(0,Math.sin(phase))**1.4*7.6 : 0
    const ax=(front?r.sx:r.hx)+(far?6:-2)
    const ay=(front?r.sy:r.hy)+(far?-3:1)
    // The stance foot holds a level contact plane. The knee and elbow bend
    // in opposite directions and absorb the height of the moving shoulders.
    const x=(front?19:-24)+(far?8:-3)+stride
    const y=(far?-5:5)-lift
    const bend=(front?-1:1)*(front?7:9)
    const kx=ax*.6+x*.4+bend
    const ky=ay*.54+y*.46-lift*.26
    const heelX=x+(front?-2:-4)-lift*.24
    const heelY=y-(front?10:9)
    oval(x+1,y+lift-.8,10-lift*.43,2.9,'#170e0e6b')
    function segment(x0,y0,x1,y1,w,h) {
      const a=Math.atan2(y1-y0,x1-x0)-Math.PI/2
      const length=Math.hypot(x1-x0,y1-y0)
      c.save();c.translate(x0,y0);c.rotate(a)
      path([-w,-1,[-w,-w*.85,0,-w,w,-4],[w*1.4,length*.3,h,length+3],
        [0,length+h,-h,length+3],[-w*1.04,length*.4,-w,-1]],
        ramp(-w,0,w,0,'#69584f','#40383a','#25232b','#191920'),ink,1.45)
      for(let j=0;j<4;j++){
        const u=length*(.36+j*.17), v=w+(h-w)*(u/length)
        line('#170f16',.9,-v*.88,u,[-v*.55,u+1,0,u+.8])
        line('#a5886066',.59,-v*.78,u-1,-v*.45,u)
      }
      c.restore()
    }
    segment(ax,ay,kx,ky,front?9.8:12,6)
    segment(kx,ky,heelX,heelY,front?8:7,5)
    segment(heelX,heelY,x,y-4,5,5)
    plate(kx,ky,7.8,6.3,front?.3:-.1,!far,front&&!far)
    if(!far){
      for(let i=0;i<3;i++)plate(kx*(1-i*.25)+heelX*i*.25-3,ky+3+i*3,3.6,3.8,.2)
      const a=Math.atan2(heelY-ky,heelX-kx)-Math.PI*.5
      c.save();c.translate(heelX,heelY);c.rotate(a)
      path([-6,-3,5,-3,6,1,-6,2],ramp(-6,0,6,0,'#f9c66d','#795332','#e6a14d','#513326'),ink,.8)
      line(gilt,.55,-6,-2,5,-2)
      stud(1,-1,.9)
      c.restore()
    }
    foot(x,y,front,far,lift)
    if(far){
      line('#0a091168',10,ax,ay,kx,ky,heelX,heelY,x,y-5)
    }
  }
  function torso(){
    const {hx:a,hy:b,sx:x,sy:y}=r
    path([a-12,b-4,[a-6,b-21,x-20,y-17,x+1,y-14],
      [x+28,y-14,x+24,y+12,x+10,y+17],
      [x-12,y+28,a+8,b+17,a-5,b+12],
      [a-19,b+7,a-15,b+1,a-12,b-4]],
      ramp(a,b-20,a,b+16,'#857867','#433e43','#322d2e','#17141b'),ink,2)
    for(let i=0;i<7;i++){
      const left=a-9+i*4.7, top=b+6-Math.cos(.6*i)*2
      line(i%2?'#5c4841':'#423437',1.4,left,top-7,[left+2,top,left-1,top+6])
    }
    // Stacked basalt scutes run across the flank. Broad slabs follow the
    // silhouette, old break surfaces glow in between the slate layers.
    for(let i=0;i<6;i++){
      const t=i/5,u=a*(1-t)+x*t,v=b*(1-t)+y*t
      plate(u-6,v-11,7,6,.39,1,i%3===0)
      plate(u-3,v-4,6.6,6.8,.42,0)
    }
    // Raised stones at the shoulder, turned back like a bull's mantle.
    for(let i=0;i<5;i++){
      const u=x-24+i*5.8,v=y-10-Math.sin(i*.61)*4
      c.save(); c.translate(u,v); c.rotate(-.75+i*.09); c.scale(.58+i*.13,.65+i*.12)
      path([-4,0,-4,-7,-1,-14,2,-12,5,-8,5,-1,0,3],
        ramp(-3,-12,3,1,'#ae9982','#4b4445','#1e1a21','#463836'),ink,1.3)
      path([-3,-7,-1,-13,2,-11,2,-6,-.4,-4],'#827975')
      line('#e1ceab',.7,-3.6,-8,-1,-13,1,-11)
      line(glow,.9,4,-2,2,-4,1,-8)
      c.restore()
    }
  }
  function neck(){
    const {mx,my,sx,sy}=r
    const tx=mx-19,ty=my-5
    path([sx-10,sy-12,[sx+5,sy-31,tx-6,ty-7,tx+5,ty-12],
      tx+14,ty+3,[tx+4,ty+34,sx+15,sy+21,sx+2,sy+15]],
      ramp(tx-14,ty-14,tx+8,ty+20,'#675856','#302c34','#4e3e38','#1b1820'),ink,1.8)
    for(let i=0;i<6;i++){
      const t=i/5
      const u=(sx+17)*(1-t)+(tx+6)*t+Math.sin(t*3)*2
      const v=(sy+12)*(1-t)+(ty+4)*t
      const w=6-t*3
      path([u-10,v-w,u+w-3,v-w-2,u+w,v,u+2,v+3,u-10,v+2],
        ramp(u-10,v,u+w,v,'#342629','#694735','#30282a'),ink,.86)
      line('#9a3c20',1.1,u-5,v+1,u+1,v+2,u+w-1,v)
      line(r.heat>.4?'#ffda72':'#f97728',.69+r.heat*.88,u-2,v+1.7,u+2,v+1,u+w-1,v)
    }
    for(let i=0;i<4;i++){
      const t=i/3,u=sx-1+(tx-sx-2)*t,v=sy-5+(ty-sy-3)*t
      plate(u-5,v-3,7.3,6.3,-.38,1)
      plate(u+2,v+3,7.2,6.4,-.46,0,true)
    }
    strap([sx+3,sy-19,[sx+4,sy-8,sx+12,sy+1,sx+22,sy+2]],4.3)
    line(gilt,.85,sx+4,sy-19,[sx+6,sy-9,sx+11,sy-2,sx+22,sy+1])
    for(let i=0;i<5;i++) stud(sx+4+1.2*i*i,sy-17+(i?5.5*i:0),1.1)
  }
  function armor(){
    const {sx:x,sy:y,hx:a,hy:b}=r
    // Rear haunch and forward shield of almost black volcanic stone.
    plate(a,b+3,10,9,.32)
    plate(a-5,b-4,8,8,.2,1,true)
    for(let [u,v,w,h,lit,hot] of [
      [4,10,8,7,0,0],[-5,7,7,7,0,1],[9,3,6,7,1,1],[0,1,8,10,1,1],
      [-7,-6,7,8,1,0],[6,-7,8,7,1,1],[-1,-11,8.8,8,1,0]]){
      plate(x+u,y+v,w,h,.25,lit,hot)
    }
    light(x+4,y+7,8,['#ffac445e','#ff651613','#ff651600'])
    // Flank stitching, hammered breast plate and steel retaining rails.
    strap([a-9,b-9,[a+3,b-18,x-6,y-12,x+2,y-7]],3.5)
    strap([x-3,y+12,[x+10,y+4,x+13,y-5]],3.7)
    line(gilt,.72,x-2,y+11,[x+10,y+2,x+12,y-6])
    stud(x+6,y+4,1.2)
    stud(x+10,y-.2,1.2)
    c.save()
    c.translate(a+10,b-13-r.lift*.52)
    c.rotate(-.16+Math.sin(r.t)*.04)
    // The surveyor's angular arch is stitched into the clan dye. Painted
    // folds deliberately leave broad solid swatches visible at game zoom.
    const wind=r.walk ? Math.sin(r.t+.9)*2.2 : r.lift*.5
    path([-8,1,[-18,6,-19,16,-30,12],[-24,16,-29,18,-32,19],
      [-19,20,-16,11,-5,13]],dye,deep,1.4)
    line('#fbd28c',.77,-11,4,[-20,7,-19,16,-28,14])
    path([-13,0,10,-1,[9,6,13+wind,16],6+wind,20,0+wind,25,
      -9+wind,21,-15+wind,17,[-11,11,-13,0]],ink,ink,1.8)
    path([-12,0,9,0,[8.7,6,12+wind,16],0+wind,24,-14+wind,17,
      [-10.7,9,-12,0]],dye,'#dfa956',1.1)
    path([-11.5,.8,-7,.8,[-9,11,-7+wind,19],-13+wind,17],
      ramp(-13,2,-7,2,'#211421ae','#11091214'))
    path([5,1,8,1,10+wind,16,4+wind,20],ramp(4,4,10,4,'#2112298a','#18112600'))
    path([-5,2,0,2,-3+wind,17], '#ffffff26')
    line('#fff2af',.75,-13+wind,16,wind,22,11+wind,15)
    line('#281524',2.7,-7,14,-2,6,4,14)
    line('#fce7a3',1.5,-7,14,-2,6,4,14)
    line('#ffe197',1.1,-5,13,2,13)
    stud(-2,6,1.65)
    line(ink,4.2,-13,1,10,-.2)
    line('#c68b4d',2.65,-13,.5,10,-.5)
    line('#ffecb4',.63,-12,-.2,10,-1.2)
    for(let i=-11;i<=9;i+=5)stud(i,.2-.05*i,1.17)
    c.restore()
    // A thick, brazed collar draped over the front of the pauldron.
    c.save(); c.translate(x+4,y-5)
    oval(0,0,5.3,5.4,ink,gilt,.82)
    oval(0,0,4.5,4.5,dye,brass,1.1)
    path([0,-3.9,2.2,0,0,3.8,-2.2,0],gilt,deep,.52)
    c.restore()
  }
  // Twin swept tusks grow from the cheekbones up and around the crown.
  function horn(far){
    c.save(); c.translate(far?-16:-24,far?-12:-10)
    c.rotate(far?.2:-.07)
    if(far)c.scale(.94,.93)
    path([-5,2,[-8,-10,1,-17,13,-18],[20,-19,26,-21,30,-25],
      [29,-17,23,-14,18,-13],[11,-12,5,-6,4,1],[0,6,-5,2]],
      ramp(3,-20,8,1,'#fff0be','#c7a370','#8b6246','#4d301f','#2d1c17'),ink,1.5)
    path([-5,0,[-5,-11,6,-16,15,-17],[22,-18,26,-20,29,-23],
      [26,-18,19,-16,15,-16],[5,-14,1,-8,-2,0]],
      ramp(-3,-5,21,-15,'#a47f59','#f8dfac','#fff6d6'))
    line('#fff9dd',.75,-4,-6,[0,-15,12,-17,16,-17],[23,-18,27,-21,29,-23])
    line('#836245',.7,-.8,-1,[1,-10,8,-14,14,-15])
    for(let i=0;i<5;i++){
      const x=-4+i*1.4, y=-3-i*2.1
      line('#45302188',.67,x,y,[x+3.5,y-.7,3+i*1.2,-2-i*1.7])
    }
    line('#321c1a',3,-5,-2,[0,-5,5,-1])
    line('#d49a4d',1.9,-5,-3,[0,-5,5,-1])
    line('#ffe284',.72,-5,-3,[0,-5,5,-1])
    if(far)path([-5,1,[-7,-12,2,-17,13,-18],[20,-19,27,-21,29,-23],
      [21,-12,7,-17,4,1]],'#5e393659')
    c.restore()
  }
  function head() {
    const {mx,my,nod,jaw,heat}=r
    c.save(); c.translate(mx,my);c.rotate(nod)
    horn(true)
    // Mandible rotates about the hinge, rather than stretching the snout.
    path([-19,-4,-2,-3,[-6,5+jaw*7,-13,9,-19,3]],'#471a11',ink,.8)
    c.save(); c.translate(-17,-.4);c.rotate(jaw)
    path([-3,-2,[3,0,10,-2,18,0],16,4,9,6,4,5,0,7,-6,3],
      ramp(1,0,0,6,'#743323','#413238','#221e22'),ink,1.24)
    path([0,-1,6,-.2,16,0,14,1.7,5,2],heat>.38?'#ff942b':'#dd4820')
    for(let i=0;i<5;i++) tooth(4+i*2.7,.6,1.6,i===4?-4.1:-1.5,.62)
    line('#a8906f',.85,7,4,12,3,16,2)
    plate(.5,2,4,4.4,0,0,true)
    c.restore()
    if(heat>.32){
      const yy=jaw*6
      light(-7,yy,11+heat*4,['#fff8ba','#ffab2ac9','#ff4f1740','#ff321000'])
      path([-15,1,[-9,.5,-3,1,2,2],[-4,1.3,-3,2.7,-1,yy+1],
        [-5,yy,-3,yy+4,-4,yy+5],[-10,yy+3,-12,3,-15,1]],'#ff8b247a')
      line('#fff5ae',1.4,-14,1,[-10,3,-7,yy,-4,yy-.9])
    }
    // Broad nasal shield and angular, slotted nostrils.
    path([-30,-1,[-29,-14,-24,-19,-13,-18],-7,-14,-4,-9,3,-7,5,-3,
      3,.1,[-6,.3,-9,-3,-14,-1],-19,3,-24,2],
      ramp(-16,-19,-13,2,'#837568','#49464a','#2d292d','#1a191c'),ink,1.53)
    for(let i=0;i<5;i++)tooth(-11+i*2.9,-1.6,1.9,i===3?4.35:2.4,-.1)
    path([-12,-9,[-8,-11,-7,-12,-5,-9],4,-7,5,-3,3,-1,-2,-1,-6,-3,-10,-3],
      ramp(-6,-10,-5,0,'#76655d','#53423b','#211c1e'),ink,.76)
    path([-9,-9,-4,-9,4,-7,0,-5,-6,-6],'#988472')
    path([-.8,-4,1.3,-6,3,-4,-.8,-3.1],deep,ink,.74)
    line('#ffc06a',.8,-1.5,-3.5,.3,-4.6)
    line('#be7745',.78,-20,-2,-14,-3,-10,-2,-5,-3)
    // Brow ridges, cheek armour and a smaller crown spur.
    path([-24,-12,-22,-21,-13,-19,-7,-23,-9,-15,-4,-13,-6,-10,
      -12,-11,-15,-9,-23,-11],ramp(-16,-20,-10,-9,'#8f8272','#4a4542','#211d23'),ink,1)
    plate(-19,-13,6.5,5.7,.22,1)
    path([-26,-5,-18,-8,-13,-6,-15,-2,-24,4,-32,2],
      ramp(-21,-6,-22,5,'#716865','#333039','#1d1c24'),ink,1.15)
    line('#a7947b',1,-29,-2,-20,-6,-15,-5)
    line(glow,1,-30,2,-25,2,-17,-2)
    line(spark,.55,-27,2,-24,1.8,-21,.4)
    path([-19,-13,-11,-11,-7,-12,-10,-7,-15,-7],ink)
    path([-16,-11,-10,-9,-11,-7.8,-14,-8.3],glow)
    line('#fff3a4',.96,-14.5,-9.8,-11.5,-9.1)
    line('#d7b887',.89,-18,-14,-13,-12,-9,-11)
    light(-13,-9.3,6.5,['#ffab3ebd','#ff662349','#ff511600'])
    horn(false)
    plate(-26,-6,4.4,4.4,.4,0)
    stud(-25,-7,1.5)
    if(heat>.34){
      light(0,1,7+heat*4,['#fff1a397','#ff77152d','#f9601100'])
    }
    c.restore()
  }
  // Rear legs disappear behind the pelvis. The foremost side of the
  // animal is lit softly from the ground by its own throat.
  oval(-1,0,39,10,'#211a1a30')
  oval(-1,0,32,7,'#24172052')
  leg(false,true); leg(true,true)
  tail(); torso(); neck()
  leg(false,false); leg(true,false)
  armor(); head()
  c.restore()
}
