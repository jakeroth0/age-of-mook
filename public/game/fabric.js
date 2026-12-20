// Banners are painted in the same logical pixels as the realm atlas.
// x,y is the mounting socket, not the fly edge or the tip of the staff.
const stripes=['#ed3643','#ff8a2a','#ffdc43','#32af68','#2866ce','#8b42b4']
const ink='#301e1b',gold='#e5ac56',glint='#fff1b8'

function gradient(c,x,y,u,v,stops){
  const paint=c.createLinearGradient(x,y,u,v)
  for(const [at,color] of stops)paint.addColorStop(at,color)
  return paint
}
function dot(c,x,y,w,h,color){
  c.fillStyle=color
  c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill()
}
function rule(c,color,width,x,y,u,v){
  c.strokeStyle=color;c.lineWidth=width
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}
function mast(c,pole,h,s){
  // Stepped bronze shoe, timber shaft, ferrules and a ball finial.
  dot(c,.4*s,pole,2.8*s,1.08*s,'#321e18a8')
  const metal=gradient(c,-1.4*s,0,1.4*s,0,[
    [0,'#603820'],[.23,gold],[.36,glint],[.63,'#bf792d'],[1,'#48261c']
  ])
  rule(c,gradient(c,-.58*s,0,.57*s,0,[[0,'#b88244'],[.25,'#eecf8c'],[.62,'#9f6834'],[1,'#805735']]),1.16*s,0,-2*s,0,pole)
  c.fillStyle=metal;c.fillRect(-1.36*s,pole-2.75*s,2.72*s,2.85*s)
  for(const y of [pole-2.9*s,pole-.36*s,-.96*s]){
    rule(c,'#885a2a',.76*s,-1.45*s,y,1.45*s,y)
    rule(c,gold,.6*s,-1.44*s,y-.21*s,1.44*s,y-.21*s)
  }
  dot(c,0,-2.35*s,1.1*s,1.34*s,metal)
  dot(c,-.38*s,-2.84*s,.44*s,.47*s,glint)
  // Small loops bind the reinforced selvage to the pole at both ends.
  for(const y of [.65*s,h-.74*s]){
    rule(c,'#412214',1.3*s,-.69*s,y,2.2*s,y+.32*s)
    rule(c,'#f6cf86',.59*s,-.76*s,y-.12*s,2.3*s,y+.1*s)
  }
}

export function drawPennant(c,color,x,y,width,height,pole,{pride=false,lean=0,wind=0}={}){
  c.save();c.translate(x,y);c.rotate(lean);c.translate(0,-pole)
  c.lineJoin='round';c.lineCap='round'
  const w=width,h=height,s=Math.min(1.15,Math.max(.62,w/22))
  mast(c,pole,h,s)
  // Map each seam onto the same undulating surface. The cloth pulls taut
  // at the rings and twists away slightly at the free lower corner.
  const px=(u,v)=>1.14*s+w*u*(1-.1*v*u-.055*Math.sin(Math.PI*v)*u+
    .016*Math.sin(6.28*v+wind)*u)
  const taper=pride ? .17 : .35
  const py=(u,v)=>h*(v*(1-taper*u)+u*.21+
    Math.sin(u*6.65-v*.43+wind)*(-.075-.07*u)+
    .075*Math.sin(wind-v*.43)*(1-u)+
    Math.sin(u*13.2+.6*v+wind)*.036*u)
  const seam=(v,back=false)=>{
    for(let i=0;i<=24;i++){
      const u=back?1-i/24:i/24
      c.lineTo(px(u,v),py(u,v))
    }
  }
  function panel(a,b){
    c.beginPath();seam(a)
    for(let j=1;j<9;j++){
      const v=a+(b-a)*j/9
      c.lineTo(px(1,v),py(1,v))
    }
    seam(b,true);c.closePath()
  }
  panel(0,1)
  c.fillStyle=pride?stripes[0]:color;c.fill()
  c.save();c.clip()
  if(pride)for(let i=1;i<6;i++){
    panel(i/6,1);c.fillStyle=stripes[i];c.fill()
  }
  c.fillStyle=gradient(c,0,0,w,h*.23,[
    [0,'#63383893'],[.065,'#81433240'],[.13,'#ffedbe44'],[.21,'#fff8d07c'],
    [.29,'#f5c18714'],[.39,'#65374758'],[.48,'#412c436e'],[.53,'#50364454'],
    [.66,'#fff7c74f'],[.73,'#ffd09229'],[.82,'#47283930'],[.9,'#57394056'],[1,'#ffdfae35']
  ])
  c.fillRect(0,-h,w*1.2,h*3)
  // Reflected sunlight catches the diagonal creases pulled from each tie.
  for(const v of [.07,.93]){
    c.beginPath();c.moveTo(s,h*v)
    c.bezierCurveTo(w*.11,h*v,w*.32,h*(.47+v*.26),w*.58,h*(.45+v*.33))
    c.quadraticCurveTo(w*.34,h*(.36+v*.21),s,h*v)
    c.fillStyle=v<.5?'#fff0b835':'#240e2045';c.fill()
  }
  for(let i=1;i<14;i++){
    c.beginPath();seam(i/14)
    c.lineWidth=.19*s;c.strokeStyle=i%2?'#371b1c38':'#ffeace2e';c.stroke()
  }
  for(const [v,col] of [[.035,'#fff1caab'],[.955,'#ffcf8055']]){
    c.beginPath();seam(v);c.lineWidth=.38*s;c.strokeStyle=col;c.stroke()
  }
  for(let i=0;i<88;i++){
    const u=(i*.38197)%1,v=(i*.7549)%1
    rule(c,i%3?'#81462338':'#ffefb957',.21*s,px(u,v),py(u,v),px(u+.052,v),py(u+.052,v))
  }
  c.fillStyle='#e9bd75ba';c.fillRect(1.12*s,0,.66*s,h)
  c.restore();c.restore()
}
